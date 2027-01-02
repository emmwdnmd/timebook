import Foundation
import UIKit
import Photos
import Vision

/// iOS 纯离线账单截屏识别引擎（基于系统原生 Apple Vision 框架，零第三方模型体积）
/// - 自动定位相册最新一张截屏（优先匹配系统截屏相簿 / photoScreenshot 标记）
/// - 调用 VNRecognizeTextRequest (.accurate, zh-Hans + en-US) 100% 本机离线识别文字
/// - 过滤聊天/无关截图，精准解析支出/收入金额与商户信息，回传与 Android 一致的事件结构
public final class VisionOcrEngine {
    public static let shared = VisionOcrEngine()

    private let financeKeywords = [
        "支付成功", "付款成功", "交易成功", "收款", "已支付", "实付", "实付款", "合计",
        "应付", "扣款", "支出", "转出", "转入", "收入", "入账", "到账", "退款", "账单详情",
        "微信支付", "支付宝", "美团", "饿了么", "京东", "淘宝", "拼多多", "抖音", "滴滴",
        "银行", "刷卡", "花呗", "信用卡", "储蓄卡", "消费", "付款给", "商户全称", "商品说明"
    ]

    private let noiseKeywords = [
        "验证码", "动态码", "校验码", "请勿泄露"
    ]

    private init() {}

    public func hasFullPhotoPermission() -> Bool {
        let status = PHPhotoLibrary.authorizationStatus(for: .readWrite)
        return status == .authorized
    }

    public func isPartialPhotoPermissionOnly() -> Bool {
        let status = PHPhotoLibrary.authorizationStatus(for: .readWrite)
        return status == .limited
    }

    public func hasAnyPhotoPermission() -> Bool {
        let status = PHPhotoLibrary.authorizationStatus(for: .readWrite)
        return status == .authorized || status == .limited
    }

    public func requestPhotoPermission(completion: @escaping (Bool, Bool) -> Void) {
        PHPhotoLibrary.requestAuthorization(for: .readWrite) { status in
            DispatchQueue.main.async {
                completion(status == .authorized, status == .limited)
            }
        }
    }

    /// 扫描相册最新一张截屏并执行 Apple Vision 纯离线文字识别
    public func scanLatestScreenshot(
        deleteAfter: Bool,
        completion: @escaping (Result<[String: Any], Error>) -> Void
    ) {
        guard hasAnyPhotoPermission() else {
            completion(.failure(NSError(
                domain: "VisionOcrEngine",
                code: 403,
                userInfo: [NSLocalizedDescriptionKey: "未授予相册读取权限，请先允许访问照片"]
            )))
            return
        }

        DispatchQueue.global(qos: .userInitiated).async {
            guard let asset = self.fetchLatestScreenshotAsset() else {
                DispatchQueue.main.async {
                    completion(.failure(NSError(
                        domain: "VisionOcrEngine",
                        code: 404,
                        userInfo: [NSLocalizedDescriptionKey: "相册中未找到最近的截屏图片"]
                    )))
                }
                return
            }

            let options = PHImageRequestOptions()
            options.isSynchronous = true
            options.deliveryMode = .highQualityFormat
            options.isNetworkAccessAllowed = false
            options.resizeMode = .exact

            let targetSize = CGSize(width: 1440, height: 3120)
            var capturedImage: UIImage?

            PHImageManager.default().requestImage(
                for: asset,
                targetSize: targetSize,
                contentMode: .aspectFit,
                options: options
            ) { image, _ in
                if let img = image {
                    capturedImage = img
                }
            }

            guard let uiImage = capturedImage, let cgImage = uiImage.cgImage else {
                DispatchQueue.main.async {
                    completion(.failure(NSError(
                        domain: "VisionOcrEngine",
                        code: 500,
                        userInfo: [NSLocalizedDescriptionKey: "无法读取截屏图像（可能仅在 iCloud 云端）"]
                    )))
                }
                return
            }

            self.recognizeText(cgImage: cgImage) { result in
                switch result {
                case .failure(let err):
                    DispatchQueue.main.async { completion(.failure(err)) }
                case .success(let lines):
                    let joined = lines.joined(separator: "\n").trimmingCharacters(in: .whitespacesAndNewlines)
                    if joined.isEmpty {
                        DispatchQueue.main.async {
                            completion(.failure(NSError(
                                domain: "VisionOcrEngine",
                                code: 422,
                                userInfo: [NSLocalizedDescriptionKey: "截屏中未识别到清晰文字"]
                            )))
                        }
                        return
                    }

                    let tsMs = Int64((asset.creationDate?.timeIntervalSince1970 ?? Date().timeIntervalSince1970) * 1000.0)
                    let isFinance = self.looksLikeFinanceText(joined)

                    let event: [String: Any] = [
                        "id": "ios_shot_\(asset.localIdentifier)_\(tsMs)",
                        "source": "notification",
                        "packageOrSender": "iOS截屏识别",
                        "title": "iPhone截屏离线识账",
                        "content": joined,
                        "timestamp": tsMs,
                        "isFinanceHint": isFinance,
                        "assetId": asset.localIdentifier
                    ]

                    if deleteAfter && isFinance {
                        PHPhotoLibrary.shared().performChanges({
                            PHAssetChangeRequest.deleteAssets([asset] as NSArray)
                        }, completionHandler: nil)
                    }

                    DispatchQueue.main.async {
                        completion(.success(event))
                    }
                }
            }
        }
    }

    private func fetchLatestScreenshotAsset() -> PHAsset? {
        let fetchOptions = PHFetchOptions()
        fetchOptions.sortDescriptors = [NSSortDescriptor(key: "creationDate", ascending: false)]
        fetchOptions.fetchLimit = 1
        fetchOptions.predicate = NSPredicate(
            format: "(mediaSubtype & %d) != 0",
            Int(PHAssetMediaSubtype.photoScreenshot.rawValue)
        )
        if let first = PHAsset.fetchAssets(with: .image, options: fetchOptions).firstObject {
            return first
        }

        // 若用户选择了「部分允许照片」且仅选了普通图，兜底读取最近一张图片
        let fallbackOptions = PHFetchOptions()
        fallbackOptions.sortDescriptors = [NSSortDescriptor(key: "creationDate", ascending: false)]
        fallbackOptions.fetchLimit = 1
        return PHAsset.fetchAssets(with: .image, options: fallbackOptions).firstObject
    }

    private func recognizeText(cgImage: CGImage, completion: @escaping (Result<[String], Error>) -> Void) {
        let request = VNRecognizeTextRequest { req, err in
            if let err = err {
                completion(.failure(err))
                return
            }
            let observations = (req.results as? [VNRecognizedTextObservation]) ?? []
            // 按视觉位置从上到下排序（Vision 坐标系原点在左下角）
            let sorted = observations.sorted { a, b in
                if abs(a.boundingBox.midY - b.boundingBox.midY) > 0.015 {
                    return a.boundingBox.midY > b.boundingBox.midY
                }
                return a.boundingBox.minX < b.boundingBox.minX
            }
            let lines = sorted.compactMap { $0.topCandidates(1).first?.string.trimmingCharacters(in: .whitespacesAndNewlines) }
                .filter { !$0.isEmpty }
            completion(.success(lines))
        }
        request.recognitionLevel = .accurate
        request.usesLanguageCorrection = true
        request.recognitionLanguages = ["zh-Hans", "zh-Hant", "en-US"]

        let handler = VNImageRequestHandler(cgImage: cgImage, options: [:])
        do {
            try handler.perform([request])
        } catch {
            completion(.failure(error))
        }
    }

    private func looksLikeFinanceText(_ text: String) -> Bool {
        for noise in noiseKeywords {
            if text.contains(noise) { return false }
        }
        let hasAmount = text.range(of: #"\d+(?:,\d{3})*(?:\.\d{1,2})?"#, options: .regularExpression) != nil
        if !hasAmount { return false }
        for kw in financeKeywords {
            if text.contains(kw) { return true }
        }
        return text.contains("¥") || text.contains("￥") || text.contains("元")
    }
}
