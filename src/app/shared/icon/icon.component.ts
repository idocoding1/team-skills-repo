import { Component, computed, inject, input } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { AlertTriangle, ArrowLeft, ArrowRight, Boxes, Check, CheckCircle2, ChevronDown, ChevronRight, CircleDot, ClipboardCheck, Clock, Columns2, Copy, Download, ExternalLink, Eye, FileArchive, FileCode, FileDiff, FileStack, Files, FileText, FilterX, FolderTree, GitCommit, Globe, History, Info, KeyRound, Languages, LayoutDashboard, LogIn, LogOut, Menu, MessageSquare, Monitor, Moon, RotateCw, Rows2, Search, Settings, ShieldAlert, ShieldCheck, Star, Sun, Terminal, UnfoldVertical, Upload, X, XCircle } from 'lucide-static';

/** Lucide icons (ISC license) as static SVG strings. Trusted: bundled at build time, never user input. */
const ICONS = {
  'alert-triangle': AlertTriangle,
  'arrow-left': ArrowLeft,
  'arrow-right': ArrowRight,
  boxes: Boxes,
  check: Check,
  'check-circle': CheckCircle2,
  'chevron-down': ChevronDown,
  'chevron-right': ChevronRight,
  'circle-dot': CircleDot,
  'clipboard-check': ClipboardCheck,
  clock: Clock,
  columns: Columns2,
  copy: Copy,
  download: Download,
  'external-link': ExternalLink,
  eye: Eye,
  'file-archive': FileArchive,
  'file-code': FileCode,
  'file-diff': FileDiff,
  'file-stack': FileStack,
  files: Files,
  'file-text': FileText,
  'filter-x': FilterX,
  'folder-tree': FolderTree,
  'git-commit': GitCommit,
  globe: Globe,
  history: History,
  info: Info,
  'key-round': KeyRound,
  languages: Languages,
  'layout-dashboard': LayoutDashboard,
  'log-in': LogIn,
  'log-out': LogOut,
  menu: Menu,
  'message-square': MessageSquare,
  monitor: Monitor,
  moon: Moon,
  'rotate-cw': RotateCw,
  rows: Rows2,
  search: Search,
  settings: Settings,
  'shield-alert': ShieldAlert,
  'shield-check': ShieldCheck,
  star: Star,
  sun: Sun,
  terminal: Terminal,
  unfold: UnfoldVertical,
  upload: Upload,
  x: X,
  'x-circle': XCircle,
} as const;

export type IconName = keyof typeof ICONS;

@Component({
  selector: 'app-icon',
  template: '',
  host: {
    'aria-hidden': 'true',
    class: 'inline-block shrink-0 [&>svg]:size-full',
    '[class]': 'size()',
    '[innerHTML]': 'svg()',
  },
})
export class IconComponent {
  private readonly sanitizer = inject(DomSanitizer);
  readonly name = input.required<IconName>();
  readonly size = input('size-4');
  protected readonly svg = computed(() => this.sanitizer.bypassSecurityTrustHtml(ICONS[this.name()]));
}
