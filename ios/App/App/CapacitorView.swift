import SwiftUI
import UIKit
import Capacitor
import CapApp_SPM

/// 时光记本自定义 Capacitor 9 桥接控制器：
/// - 自动注册纯 Swift 原生插件 AutoLedgerPlugin（无需改动 project.pbxproj）
/// - 统一暖杏纸白底色、关闭双倍安全区偏移与边缘误触返回手势
public final class TimeBookBridgeViewController: CAPBridgeViewController {
    override public func capacitorDidLoad() {
        super.capacitorDidLoad()
        bridge?.registerPluginInstance(AutoLedgerPlugin())
    }

    override public func viewDidLoad() {
        super.viewDidLoad()
        let warmPaper = UIColor(red: 245.0 / 255.0, green: 236.0 / 255.0, blue: 224.0 / 255.0, alpha: 1.0)
        view.backgroundColor = warmPaper
        webView?.backgroundColor = warmPaper
        webView?.scrollView.backgroundColor = warmPaper
        webView?.scrollView.bounces = false
        webView?.scrollView.contentInsetAdjustmentBehavior = .never
        webView?.allowsBackForwardNavigationGestures = false
    }
}

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        TimeBookBridgeViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}
