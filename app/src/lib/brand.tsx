import type { ComponentType } from "react";
import {
  AlarmClock, Armchair, Award, BadgePercent, BarChart3, BookOpen, Boxes, BriefcaseBusiness, Building, Building2,
  CalendarCheck2, CalendarClock, CalendarDays, CalendarHeart, Car, CheckCheck, CheckSquare, ClipboardCheck, ClipboardList,
  Clock, Coffee, Cog, Coins, Container, CreditCard, Crown, Dumbbell, FileSignature, FileSpreadsheet, FileText, Flame,
  Footprints, Forklift, Gem, Gift, GraduationCap, Handshake, HardHat, Heart, HeartHandshake, HeartPulse, KanbanSquare,
  Layers, LayoutDashboard, LifeBuoy, ListChecks, Magnet, Map, MapPinCheck, MessageSquareHeart, Network, Package,
  PackageCheck, Palette, PartyPopper, PhoneCall, Plane, Presentation, Receipt, ReceiptText, Rocket, RotateCcw, Scale,
  Scissors, Settings2, Shield, ShieldCheck, ShoppingBag, ShoppingCart, Sparkles, Star, Stethoscope, Store, Target,
  Tickets, TrendingUp, Trophy, Truck, Users, Users2, UtensilsCrossed, Wallet, Warehouse, Workflow, Zap,
  Box, Plus, Search, Bell, Menu, Home, LogOut, ChevronLeft, ChevronRight, ChevronDown, Filter, Download, Upload,
  Pencil, Trash2, Eye, Check, AlertTriangle, Info, Lock, Globe, Smartphone, Send, Bot, MessageSquare, Kanban,
  type LucideProps,
} from "lucide-react";

const ICON_MAP: Record<string, ComponentType<LucideProps>> = {
  AlarmClock, Armchair, Award, BadgePercent, BarChart3, BookOpen, Boxes, BriefcaseBusiness, Building, Building2,
  CalendarCheck2, CalendarClock, CalendarDays, CalendarHeart, Car, CheckCheck, CheckSquare, ClipboardCheck, ClipboardList,
  Clock, Coffee, Cog, Coins, Container, CreditCard, Crown, Dumbbell, FileSignature, FileSpreadsheet, FileText, Flame,
  Footprints, Forklift, Gem, Gift, GraduationCap, Handshake, HardHat, Heart, HeartHandshake, HeartPulse, KanbanSquare,
  Layers, LayoutDashboard, LifeBuoy, ListChecks, Magnet, Map, MapPinCheck, MessageSquareHeart, Network, Package,
  PackageCheck, Palette, PartyPopper, PhoneCall, Plane, Presentation, Receipt, ReceiptText, Rocket, RotateCcw, Scale,
  Scissors, Settings2, Shield, ShieldCheck, ShoppingBag, ShoppingCart, Sparkles, Star, Stethoscope, Store, Target,
  Tickets, TrendingUp, Trophy, Truck, Users, Users2, UtensilsCrossed, Wallet, Warehouse, Workflow, Zap,
  Box, Plus, Search, Bell, Menu, Home, LogOut, ChevronLeft, ChevronRight, ChevronDown, Filter, Download, Upload,
  Pencil, Trash2, Eye, Check, AlertTriangle, Info, Lock, Globe, Smartphone, Send, Bot, MessageSquare, Kanban,
};

export function IconByName({ name, className = "h-5 w-5", size }: { name?: string; className?: string; size?: number }) {
  const Cmp = (name && ICON_MAP[name]) || Sparkles;
  return <Cmp className={className} {...(size ? { size } : {})} />;
}

export function ParamisMark({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs>
        <linearGradient id="pm-terracotta-grad" x1="8" y1="58" x2="56" y2="6" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#AD3926" />
          <stop offset="100%" stopColor="#C74D38" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="15" fill="url(#pm-terracotta-grad)" />
      <rect x="14" y="37" width="8" height="14" rx="2.5" fill="#FFE3D8" />
      <rect x="28" y="29" width="8" height="22" rx="2.5" fill="#FFFFFF" opacity="0.95" />
      <rect x="42" y="22" width="8" height="29" rx="2.5" fill="#FFD2C2" />
      <path d="M 16 30 L 31 20 L 48 11" stroke="#FFFFFF" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M 40 11 L 48 11 L 48 19" stroke="#FFFFFF" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function ParamisLogo({
  size = "md",
  dark = false,
  subtitle = true,
}: {
  size?: "sm" | "md" | "lg";
  dark?: boolean;
  subtitle?: boolean;
}) {
  const dims = size === "sm" ? "h-8 w-8" : size === "lg" ? "h-12 w-12" : "h-10 w-10";
  const titleCls = size === "sm" ? "text-lg" : size === "lg" ? "text-2xl" : "text-xl";
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <ParamisMark className={dims} />
      <span className="flex flex-col leading-none">
        <span className={`${titleCls} font-black tracking-tight ${dark ? "text-[#FCFBF9]" : "text-[var(--text-primary)]"}`}>پارامیس</span>
        {subtitle && (
          <span className={`mt-1.5 text-[10px] font-bold tracking-[0.22em] font-latin ${dark ? "text-[#F5A893]" : "text-[var(--accent-primary)]"}`}>
            PARAMIS
          </span>
        )}
      </span>
    </span>
  );
}

export function ParamisSeal({ className = "h-32 w-32" }: { className?: string }) {
  return (
    <div className={`relative ${className}`} aria-hidden="true">
      <svg viewBox="0 0 200 200" className="animate-seal h-full w-full">
        <defs>
          <path id="seal-circle-path" d="M 100, 100 m -78, 0 a 78,78 0 1,1 156,0 a 78,78 0 1,1 -156,0" />
        </defs>
        <circle cx="100" cy="100" r="96" fill="#1E1A14" />
        <circle cx="100" cy="100" r="84" fill="none" stroke="#EE8B75" strokeWidth="1" strokeDasharray="3 4" opacity="0.7" />
        <text fill="#F5B5A3" fontSize="11.5" fontWeight="700" letterSpacing="0.8">
          <textPath href="#seal-circle-path" startOffset="0%">
            پارامیس • سیستم‌عامل کسب‌وکار هوشمند • PARAMIS BOS •
          </textPath>
        </text>
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <ParamisMark className="h-12 w-12" />
      </div>
    </div>
  );
}
