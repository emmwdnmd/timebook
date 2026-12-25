import React from 'react';
import {
  Banknote,
  BookOpen,
  Briefcase,
  Building2,
  CandlestickChart,
  Car,
  Coffee,
  Cpu,
  CreditCard,
  Droplets,
  Dumbbell,
  Gamepad2,
  Gift,
  HeartPulse,
  Home,
  Landmark,
  Layers,
  MessageCircle,
  PawPrint,
  Plane,
  PlusCircle,
  Receipt,
  RotateCcw,
  Shirt,
  ShoppingBag,
  Sparkles,
  Store,
  Tag,
  TrendingUp,
  Utensils,
  Wallet,
  Zap,
} from 'lucide-react';

const ICON_MAP: Record<string, React.ComponentType<{ size?: number; strokeWidth?: number }>> = {
  Utensils,
  Coffee,
  Droplets,
  Home,
  Car,
  ShoppingBag,
  Shirt,
  Cpu,
  Gamepad2,
  Dumbbell,
  HeartPulse,
  BookOpen,
  Gift,
  PawPrint,
  Plane,
  Store,
  CandlestickChart,
  Layers,
  Briefcase,
  TrendingUp,
  Sparkles,
  Zap,
  Building2,
  Receipt,
  RotateCcw,
  PlusCircle,
  MessageCircle,
  Wallet,
  Landmark,
  CreditCard,
  Banknote,
  Tag,
};

export const AVAILABLE_ICON_NAMES = Object.keys(ICON_MAP);

interface IconBadgeProps {
  icon: string;
  color: string;
  size?: number;
  boxSize?: number;
}

export const IconBadge: React.FC<IconBadgeProps> = ({
  icon,
  color,
  size = 18,
  boxSize = 38,
}) => {
  const IconComp = ICON_MAP[icon] || Tag;
  return (
    <div
      style={{
        width: boxSize,
        height: boxSize,
        borderRadius: Math.round(boxSize * 0.34),
        backgroundColor: `${color}1D`,
        border: `1px solid ${color}4D`,
        color,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}
    >
      <IconComp size={size} strokeWidth={2} />
    </div>
  );
};
