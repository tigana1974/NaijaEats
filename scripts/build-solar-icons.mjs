// Builds src/components/icons/solar.generated.tsx from the Solar SVG pack that
// lives in the Spyda project.
//
//   node scripts/build-solar-icons.mjs [path/to/Font]
//
// Screens keep the icon names they already used (lucide, Ionicons, Phosphor);
// this table says which Solar drawing each name maps to. To add an icon, add a
// row and re-run the script.
//
// Styles: outline names use Solar "line-duotone" (Spyda's style), names that
// mean "selected / filled" use "bold", and the accent icons that used to be
// Phosphor duotones use "bold-duotone".
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const fontDir = resolve(process.argv[2] ?? join(root, "../Sypda/spyda-client/Font"));

/**
 * name -> Solar file. `glyph` keeps only the mark inside a circle icon (Solar
 * has no bare check, cross, plus or minus) and scales it to fill the square.
 */
const LINE = {
  Activity: "pulse",
  AlertCircle: "danger-circle",
  AlertOctagon: "danger",
  AlertTriangle: "danger-triangle",
  ArrowDownLeft: "arrow-left-down",
  ArrowLeft: "arrow-left",
  ArrowRight: "arrow-right",
  ArrowUp: "arrow-up",
  ArrowUpRight: "arrow-right-up",
  AtSign: "mention-circle",
  Ban: "forbidden-circle",
  Banknote: "banknote",
  BarChart3: "chart",
  Bell: "bell",
  Bike: "scooter",
  BookOpen: "book-2",
  Building2: "buildings-2",
  Calendar: "calendar",
  CalendarClock: "calendar-date",
  CalendarHeart: "calendar-mark",
  CalendarX: "calendar-minimalistic",
  Camera: "camera",
  Check: { file: "check-circle", glyph: 1.6 },
  CheckCheck: "check-read",
  CheckCircle: "check-circle",
  CheckCircle2: "check-circle",
  ChefHat: "chef-hat",
  ChevronDown: "alt-arrow-down",
  ChevronDownIcon: "alt-arrow-down",
  ChevronLeft: "alt-arrow-left",
  ChevronLeftIcon: "alt-arrow-left",
  ChevronRight: "alt-arrow-right",
  ChevronRightIcon: "alt-arrow-right",
  ChevronUp: "alt-arrow-up",
  ClipboardCheck: "clipboard-check",
  ClipboardList: "clipboard-list",
  Clock: "clock-circle",
  Clock3: "clock-circle",
  Coins: "dollar",
  Copy: "copy",
  CornerUpRight: "forward",
  CreditCard: "card",
  Crosshair: "gps",
  Crown: "crown",
  Delete: "backspace",
  DollarSign: "dollar-minimalistic",
  Download: "download-minimalistic",
  ExternalLink: "square-arrow-right-up",
  Eye: "eye",
  EyeOff: "eye-closed",
  FileCheck2: "file-check",
  FileText: "document-text",
  Filter: "filter",
  Gauge: "spedometer-middle",
  Gift: "gift",
  Globe: "global",
  GraduationCap: "square-academic-cap",
  Grid3x3: "widget-5",
  GripVertical: "reorder",
  HandCoins: "hand-money",
  Heart: "heart",
  HelpCircle: "question-circle",
  History: "history",
  Home: "home-2",
  HomeIcon: "home-2",
  Image: "gallery",
  Info: "info-circle",
  KeyRound: "key",
  Landmark: "safe-2",
  Laptop: "laptop",
  LayoutGrid: "widget",
  Link2: "link-minimalistic-2",
  List: "list",
  Loader2: "refresh",
  LocateFixed: "gps",
  Lock: "lock",
  LogOut: "logout-2",
  Mail: "letter",
  MapPin: "map-point",
  MapPinOff: "map-point-remove",
  Megaphone: "volume-loud",
  Menu: "hamburger-menu",
  MessageCircle: "chat-round-line",
  MessageSquare: "chat-square",
  MessagesSquare: "chat-round-dots",
  Minus: { file: "minus-circle", glyph: 1.6 },
  Monitor: "monitor",
  Moon: "moon",
  MoreHorizontal: "menu-dots",
  MoreVertical: { file: "menu-dots", rotate: true },
  MousePointerClick: "cursor",
  Navigation: "map-arrow-right",
  Package: "box",
  PackageCheck: "bag-check",
  PackageOpen: "box-minimalistic",
  PanelLeft: "siderbar",
  Pause: "pause",
  Pencil: "pen",
  Percent: "sale",
  PercentCircle: "sale",
  Phone: "phone",
  PieChart: "pie-chart-2",
  Play: "play",
  Plus: { file: "add-circle", glyph: 1.6 },
  PowerOff: "power",
  Receipt: "bill",
  ReceiptText: "bill-list",
  RefreshCcw: "refresh",
  Rocket: "rocket",
  RotateCcw: "restart",
  Route: "routing-2",
  Save: "diskette",
  ScrollText: "document-text",
  Search: "magnifer",
  Send: "plain",
  Settings: "settings",
  Settings2: "tuning-2",
  Share2: "share",
  Shield: "shield",
  ShieldAlert: "shield-warning",
  ShieldCheck: "shield-check",
  ShoppingBag: "bag-4",
  ShoppingBasket: "bag-3",
  ShoppingCart: "cart-large-2",
  Smartphone: "smartphone",
  Smile: "smile-circle",
  Soup: "ladle",
  Sparkles: "stars",
  StarOff: "star-circle",
  StickyNote: "notes",
  Store: "shop",
  Sun: "sun-2",
  Tablet: "tablet",
  Tag: "tag",
  ThumbsDown: "dislike",
  TicketPercent: "ticket-sale",
  Timer: "stopwatch",
  Trash: "trash-bin-minimalistic",
  Trash2: "trash-bin-minimalistic",
  TrendingUp: "graph-up",
  Trophy: "cup-star",
  Truck: "delivery",
  Upload: "upload-minimalistic",
  User: "user",
  UserCheck: "user-check",
  UserCog: "user-id",
  UserPlus: "user-plus",
  Users: "users-group-rounded",
  Utensils: "chef-hat-minimalistic",
  UtensilsCrossed: "plate",
  Wallet: "wallet",
  X: { file: "close-circle", glyph: 1.8 },
  XCircle: "close-circle",
  Zap: "bolt",

  IoAdd: { file: "add-circle", glyph: 1.6 },
  IoRemove: { file: "minus-circle", glyph: 1.6 },
  IoBagHandleOutline: "bag-4",
  IoBicycleOutline: "scooter",
  IoCalendarOutline: "calendar",
  IoCallOutline: "phone",
  IoCartOutline: "cart-large-2",
  IoChatbubbleEllipsesOutline: "chat-round-dots",
  IoChatbubblesOutline: "chat-round-line",
  IoChevronBack: "alt-arrow-left",
  IoEllipsisVertical: { file: "menu-dots", rotate: true },
  IoFlameOutline: "fire",
  IoHeartOutline: "heart",
  IoHelpCircleOutline: "question-circle",
  IoHomeOutline: "home-2",
  IoInformationCircleOutline: "info-circle",
  IoLeafOutline: "leaf",
  IoLocationOutline: "map-point",
  IoPersonCircleOutline: "user-circle",
  IoReceiptOutline: "bill-list",
  IoSearch: "magnifer",
  IoShareOutline: "share",
  IoTimeOutline: "clock-circle",
  IoWalletOutline: "wallet",
};

const BOLD = {
  Star: "star",
  IoStar: "star",
  IoBagHandle: "bag-4",
  IoCalendar: "calendar",
  IoCart: "cart-large-2",
  IoChatbubbleEllipses: "chat-round-dots",
  IoChatbubbles: "chat-round-line",
  IoFlame: "fire",
  IoHeart: "heart",
  IoHome: "home-2",
  IoLocation: "map-point",
  IoNotifications: "bell",
  IoPersonCircle: "user-circle",
  IoTime: "clock-circle",
};

const DUOTONE = {
  PiBagDuotone: "bag-4",
  PiBankDuotone: "safe-2",
  PiBarbellDuotone: "dumbbell-large",
  PiBasketDuotone: "bag-3",
  PiBellDuotone: "bell",
  PiBuildingsDuotone: "buildings-2",
  PiCalendarCheckDuotone: "calendar-mark",
  PiCameraDuotone: "camera",
  PiChartBarDuotone: "chart",
  PiChartLineUpDuotone: "graph-up",
  PiChatCircleDotsDuotone: "chat-round-dots",
  PiCheckCircleDuotone: "check-circle",
  PiChefHatDuotone: "chef-hat",
  PiCircleDashedDuotone: "record-circle",
  PiClipboardTextDuotone: "clipboard-text",
  PiClockCounterClockwiseDuotone: "history",
  PiClockDuotone: "clock-circle",
  PiCoffeeDuotone: "cup-hot",
  PiCompassDuotone: "compass",
  PiConfettiDuotone: "confetti",
  PiCookieDuotone: "donut-bitten",
  PiCookingPotDuotone: "ladle",
  PiCreditCardDuotone: "card",
  PiCrownDuotone: "crown",
  PiDeviceMobileSpeakerDuotone: "smartphone",
  PiEyeDuotone: "eye",
  PiFileDuotone: "file",
  PiFilesDuotone: "documents",
  PiForkKnifeDuotone: "plate",
  PiGearSixDuotone: "settings",
  PiGiftDuotone: "gift",
  PiHandCoinsDuotone: "hand-money",
  PiHeadsetDuotone: "headphones-round",
  PiHeartDuotone: "heart",
  PiHouseDuotone: "home-2",
  PiImageDuotone: "gallery",
  PiImagesDuotone: "gallery-wide",
  PiKeyDuotone: "key",
  PiLeafDuotone: "leaf",
  PiLightningDuotone: "bolt",
  PiLockKeyDuotone: "lock-keyhole",
  PiMedalDuotone: "medal-ribbon-star",
  PiMegaphoneDuotone: "volume-loud",
  PiMicrophoneDuotone: "microphone",
  PiMoonStarsDuotone: "moon-stars",
  PiMopedDuotone: "scooter",
  PiPackageDuotone: "box",
  PiPaperPlaneTiltDuotone: "plain",
  PiPaperclipDuotone: "paperclip",
  PiPencilSimpleDuotone: "pen",
  PiPercentDuotone: "sale",
  PiPlusCircleDuotone: "add-circle",
  PiPlusDuotone: { file: "add-circle", style: "line-duotone", glyph: 1.6 },
  PiQrCodeDuotone: "qr-code",
  PiReceiptDuotone: "bill-list",
  PiSealCheckDuotone: "verified-check",
  PiShieldCheckDuotone: "shield-check",
  PiSignOutDuotone: "logout-2",
  PiSparkleDuotone: "stars",
  PiSquaresFourDuotone: "widget",
  PiStarDuotone: "star",
  PiStorefrontDuotone: "shop",
  PiTagDuotone: "tag",
  PiTargetDuotone: "target",
  PiTimerDuotone: "stopwatch",
  PiTruckDuotone: "delivery",
  PiUserCircleDuotone: "user-circle",
  PiUsersThreeDuotone: "users-group-rounded",
  PiWalletDuotone: "wallet",
};

const LINE_WEIGHT = 1.75;

function build(name, spec, defaultStyle) {
  const {
    file,
    glyph,
    rotate,
    style = defaultStyle,
  } = typeof spec === "string" ? { file: spec } : spec;
  const path = join(fontDir, `${file}-${style}.svg`);
  if (!existsSync(path)) throw new Error(`${name}: ${file}-${style}.svg is not in the pack`);
  const match = readFileSync(path, "utf8").match(/<svg[^>]*>([\s\S]*)<\/svg>/);
  if (!match) throw new Error(`${path} is not an svg`);
  let body = match[1].trim();
  if (/\sid="/.test(body)) {
    // Ids are document-global; prefix them so two icons never collide.
    body = body.replace(/\sid="([^"]+)"/g, ` id="${name}-$1"`);
    body = body.replace(/url\(#([^)]+)\)/g, `url(#${name}-$1)`);
  }
  if (style === "line-duotone") {
    // Spyda shows these at 20px and up. NaijaEats uses them at 14-16px, often
    // over photos, so the line and its lighter half are both a touch stronger.
    body = body.replace(/stroke-width="1\.5"/g, `stroke-width="${LINE_WEIGHT}"`);
    body = body.replace(/opacity="\.5"/g, 'opacity=".65"');
  }
  if (glyph) {
    body = body.replace(/<circle[^>]*\/>/g, "");
    // Divide the stroke by the same factor so the mark keeps the set's weight.
    body = body.replaceAll(`stroke-width="${LINE_WEIGHT}"`, `stroke-width="${+(LINE_WEIGHT / glyph).toFixed(3)}"`);
    body = `<g transform="translate(12 12) scale(${glyph}) translate(-12 -12)">${body}</g>`;
  }
  if (rotate) body = `<g transform="rotate(90 12 12)">${body}</g>`;
  return `/** ${file} · ${style} */\nexport const ${name} = /*#__PURE__*/ icon(${JSON.stringify(name)}, ${JSON.stringify(body)});`;
}

const failures = [];
const rows = [];
for (const [map, style] of [
  [LINE, "line-duotone"],
  [BOLD, "bold"],
  [DUOTONE, "bold-duotone"],
]) {
  for (const [name, spec] of Object.entries(map)) {
    try {
      rows.push(build(name, spec, style));
    } catch (err) {
      failures.push(err.message);
    }
  }
}
if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}

const outDir = join(root, "src/components/icons");
mkdirSync(outDir, { recursive: true });
writeFileSync(
  join(outDir, "solar.generated.tsx"),
  `// Generated by scripts/build-solar-icons.mjs from the Solar icon pack. Do not edit.
import { icon } from "./icon";

${rows.join("\n\n")}
`,
);
console.log(`wrote ${rows.length} icons`);
