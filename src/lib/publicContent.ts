export type PublicPageId =
  | 'home'
  | 'features'
  | 'security'
  | 'pricing'
  | 'payments'
  | 'manual'
  | 'about'
  | 'contact';

export type PolicyDocId = 'privacy' | 'dpa' | 'deletion' | 'cookies';

export interface PublicFaqItem {
  q: string;
  a: string;
}

export interface PublicSiteContent {
  heroHeadline: string;
  heroSubheadline: string;
  billingPeriodLabel: string;
  aboutMission: string;
  aboutVision: string;
  creatorCredit: string;
  supportEmail: string;
  supportWhatsapp: string;
  receiverNumber: string;
  paymentInstructions: string;
  internationalPaymentsNote: string;
  maintenanceNotice: string;
  faqs: PublicFaqItem[];
  updatedAt?: number;
}

export const DEFAULT_PUBLIC_SITE_CONTENT: PublicSiteContent = {
  heroHeadline: 'Your Digital World. Organized. Protected. Accessible Anywhere.',
  heroSubheadline:
    'ACNOBASE is a modern cloud storage platform designed to help individuals securely store, organize, access, and share their digital files from anywhere in the world.',
  billingPeriodLabel: 'Monthly (30 days)',
  aboutMission:
    'ACNOBASE is a cloud storage platform built to make digital file management simple, accessible, and organized. Our goal is to provide people with a dependable place to store, manage, and share their digital content across devices and locations.',
  aboutVision:
    'To serve individuals and creators worldwide with clear privacy commitments, transparent storage quotas, international phone and email sign-in, and dependable resumable uploads even on slower mobile networks.',
  creatorCredit: 'THATA',
  supportEmail: 'rhrfcb@gmail.com',
  supportWhatsapp: '+8801983663673',
  receiverNumber: '01983663673',
  paymentInstructions:
    'Send the exact BDT amount via Send Money / Payment to the verified receiver number below, then submit your sender reference and transaction ID for manual billing verification.',
  internationalPaymentsNote:
    'Bangladesh mobile financial services (bKash, Nagad, Rocket, PathaoPay, CellFin, Muktopay, TallyPay) are active today. International card and multi-currency gateways are planned and will be enabled without altering existing accounts.',
  maintenanceNotice: '',
  faqs: [
    {
      q: 'What is included in the Free plan?',
      a: 'Every account receives 5 GB of private storage with folder organization, resumable uploads, PDF/video/audio previews, file sharing, device management, and 8 single-use PIN recovery codes.',
    },
    {
      q: 'Can I register from outside Bangladesh?',
      a: 'Yes. ACNOBASE accepts international email addresses, Google Sign-In, and international phone numbers validated in standard E.164 format across more than 100 countries.',
    },
    {
      q: 'What happens to my files if a subscription expires or is downgraded?',
      a: 'ACNOBASE never silently deletes existing user files on expiry or downgrade. If your stored bytes exceed your available quota, new uploads are paused until you renew, upgrade, or free up space.',
    },
    {
      q: 'How are manual payments verified?',
      a: 'After you submit your sender number, amount, and transaction ID, an authorized billing administrator verifies the transaction independently before activating your plan. Duplicate transaction IDs are rejected automatically.',
    },
    {
      q: 'Can administrators browse my private documents?',
      a: 'No routine file browsing is built into the ACNOBASE Admin Control Center. Administrators manage operational metadata, quotas, subscriptions, abuse flags, and security logs only.',
    },
    {
      q: 'Does ACNOBASE currently use end-to-end zero-knowledge encryption?',
      a: 'Not yet. Today, ACNOBASE protects files using HTTPS encryption in transit, server-confined storage, strict role/owner access controls, and short-lived signed preview tokens. True client-side end-to-end encryption is on the future roadmap.',
    },
  ],
};

export interface FeatureItem {
  title: string;
  description: string;
  category: 'Storage' | 'Media' | 'Sharing' | 'Security' | 'Account';
  status: 'available' | 'planned';
}

export const PLATFORM_FEATURES: FeatureItem[] = [
  {
    title: 'Cloud file storage',
    description: 'Store documents, archives, videos, audio, and photos with real byte-level quota accounting and disk reconciliation.',
    category: 'Storage',
    status: 'available',
  },
  {
    title: 'Folders and subfolders',
    description: 'Organize digital files inside nested folders with breadcrumb navigation, rename, move, star, and Trash recovery.',
    category: 'Storage',
    status: 'available',
  },
  {
    title: 'Large-file and resumable uploads',
    description: 'Chunked uploads with automatic retries, pause/resume controls, speed/ETA readouts, and recovery after browser refresh.',
    category: 'Storage',
    status: 'available',
  },
  {
    title: 'File search, Recent, Starred, and Trash',
    description: 'Locate files by name or category quickly, view recent activity, bookmark key items, and restore deleted files from Trash.',
    category: 'Storage',
    status: 'available',
  },
  {
    title: 'Built-in PDF viewer',
    description: 'Read PDF documents directly in the browser with page navigation, zoom, search, and printing via authenticated tokens.',
    category: 'Media',
    status: 'available',
  },
  {
    title: 'Video, audio, and image previews',
    description: 'Stream long videos with range-request seeking, play audio files, and inspect images without making files publicly accessible.',
    category: 'Media',
    status: 'available',
  },
  {
    title: 'Bulk ZIP download',
    description: 'Select multiple files and export them together as a single compressed ZIP archive from your Drive.',
    category: 'Storage',
    status: 'available',
  },
  {
    title: 'Direct sharing by phone or email',
    description: 'Share files or folders directly with registered international phone numbers or emails with viewer, commenter, or editor roles.',
    category: 'Sharing',
    status: 'available',
  },
  {
    title: 'Shared with Me and Shared by Me',
    description: 'Accept or decline incoming invitations, audit outgoing access, and revoke permissions instantly at any time.',
    category: 'Sharing',
    status: 'available',
  },
  {
    title: 'Device management & login approvals',
    description: 'Track active sessions, enforce single-device logout, and require owner approval before unrecognized devices sign in.',
    category: 'Security',
    status: 'available',
  },
  {
    title: '5-digit PIN & one-time recovery codes',
    description: 'Salted server-side PIN hashing with brute-force lockouts plus 8 single-use high-entropy recovery codes.',
    category: 'Security',
    status: 'available',
  },
  {
    title: 'Subscriptions, notifications & support',
    description: 'Monitor real storage usage, submit payment proofs, read operational alerts, and file support tickets directly.',
    category: 'Account',
    status: 'available',
  },
  {
    title: 'SMS OTP & email-link verification globally',
    description: 'Live SMS OTP via Firebase Phone Auth and email verification links require activating billing/providers in Firebase Console.',
    category: 'Security',
    status: 'planned',
  },
  {
    title: 'Client-side end-to-end encryption (E2EE)',
    description: 'Zero-knowledge browser-side file encryption keys held strictly by the user are planned for a future major release.',
    category: 'Security',
    status: 'planned',
  },
  {
    title: 'Multi-currency card checkout',
    description: 'Direct international card/Stripe/PayPal subscriptions alongside existing Bangladesh mobile financial services.',
    category: 'Account',
    status: 'planned',
  },
  {
    title: 'Full file version history restore',
    description: 'Metadata version counters exist today; browsing and restoring earlier binary revisions is planned next.',
    category: 'Storage',
    status: 'planned',
  },
];

export interface ManualArticle {
  id: string;
  category: 'Getting Started' | 'File Management' | 'File Sharing' | 'Storage & Subscription' | 'Security';
  title: string;
  steps: string[];
}

export const USER_MANUAL_ARTICLES: ManualArticle[] = [
  {
    id: 'create-account',
    category: 'Getting Started',
    title: 'Creating an international account',
    steps: [
      'Click Create Account from the homepage or Sign In screen.',
      'Choose Phone number (with searchable country selector and E.164 validation), Email, or Continue with Google.',
      'For manual registration, enter your full name and set a matching 5-digit PIN.',
      'Save all 8 one-time recovery codes immediately — they are shown only once and are required to reset a forgotten PIN.',
    ],
  },
  {
    id: 'sign-in',
    category: 'Getting Started',
    title: 'Signing in safely from any country',
    steps: [
      'Open Sign In and enter your registered international phone number (pick your country code), email address, or click Continue with Google.',
      'If single-device protection is active, signing in on a new device automatically ends the older session.',
      'If you enabled new-device owner approval, confirm the login alert inside your existing trusted session before the new device gains access.',
    ],
  },
  {
    id: 'upload-files',
    category: 'File Management',
    title: 'Uploading large videos and PDFs',
    steps: [
      'Click Upload in your Drive sidebar or drag and drop files directly onto the file area.',
      'Large files are split into resilient chunks with automatic retries if your mobile network momentarily drops.',
      'Open the Upload Center to pause, resume, or recover unfinished uploads after a browser refresh.',
    ],
  },
  {
    id: 'organize-files',
    category: 'File Management',
    title: 'Creating folders, moving, starring, and restoring',
    steps: [
      'Use New folder to build nested project hierarchies inside My Drive.',
      'Use row or grid actions to rename, move between folders, star important items, or send items to Trash.',
      'Deleted files stay in Trash until you restore them or permanently delete them to release storage bytes.',
    ],
  },
  {
    id: 'share-files',
    category: 'File Sharing',
    title: 'Sharing files with viewer, commenter, or editor permissions',
    steps: [
      'Click Share on any file or folder in your Drive.',
      'Enter the recipient’s registered international phone number or email address and pick Viewer, Commenter, or Editor.',
      'Recipients must accept invitations inside Shared with Me. You can modify or revoke access immediately from Shared by Me.',
    ],
  },
  {
    id: 'check-storage',
    category: 'Storage & Subscription',
    title: 'Checking storage usage and plan quotas',
    steps: [
      'Open the Storage tab to inspect used bytes, allocated quota, category breakdown, and your ledger history.',
      'Click Reconcile storage anytime to cross-check your recorded quota against real stored files on disk.',
      'If a plan expires and usage exceeds quota, existing files stay safe — only new uploads are paused.',
    ],
  },
  {
    id: 'submit-payment',
    category: 'Storage & Subscription',
    title: 'Upgrading storage and submitting payment proof',
    steps: [
      'Open Subscription and select Basic (20 GB · 700 BDT) or Pro (30 GB · 1,400 BDT).',
      'Send the exact BDT amount using bKash, Nagad, Rocket, PathaoPay, CellFin, Muktopay, or TallyPay to the verified receiver number shown.',
      'Submit your sender reference, exact amount, and unique Transaction ID. Your quota upgrades atomically after administrator verification.',
    ],
  },
  {
    id: 'manage-devices',
    category: 'Security',
    title: 'Managing active devices and security settings',
    steps: [
      'Open Security & Privacy in your dashboard to review active sessions and login history.',
      'Toggle single-device enforcement, new-device owner approval, or IP risk protection according to your comfort level.',
      'If you see unrecognized activity, revoke the session immediately and rotate your 5-digit PIN.',
    ],
  },
  {
    id: 'recover-pin',
    category: 'Security',
    title: 'Resetting a forgotten 5-digit PIN',
    steps: [
      'Select Forgot PIN on the Sign In screen.',
      'Enter your registered international phone number or email and one unused recovery code.',
      'Choose a new 5-digit PIN. The used code is invalidated immediately, older sessions are revoked, and you receive a security notification.',
    ],
  },
];

export const POLICY_DOCUMENTS: Record<PolicyDocId, { title: string; updated: string; paragraphs: string[] }> = {
  privacy: {
    title: 'Privacy Policy',
    updated: 'Effective December 2026',
    paragraphs: [
      'ACNOBASE collects only the account information needed to authenticate you, maintain your storage quota, process subscription applications, and deliver security alerts. Files you upload are private by default.',
      'Phone numbers and email addresses are stored in protected directories using cryptographic hashes and masked displays whenever possible so public enumeration is prevented.',
      'Administrative consoles expose operational metadata (account status, byte totals, payment proofs, security incidents, and share edges). Administrators do not routinely browse, preview, or download private user document contents.',
      'You control who accesses your shared files and may revoke sharing invitations at any time. No online platform can guarantee zero risk, so keep your credentials and recovery codes strictly private.',
    ],
  },
  dpa: {
    title: 'Data Processing Information',
    updated: 'Effective December 2026',
    paragraphs: [
      'Purpose of processing: providing authenticated cloud storage, resumable uploads, short-lived signed file previews, direct sharing invitations, manual billing verification, and security abuse prevention.',
      'Encryption status (transparent disclosure): HTTPS encrypts data in transit between your browser and ACNOBASE servers. Files are isolated inside server-confined storage with application-level owner checks and short-lived preview tokens. Client-side zero-knowledge end-to-end encryption is planned for a future release and is not claimed today.',
      'Audit and retention: administrative actions and payment decisions write immutable audit entries to prevent fraud and double-crediting. Operational records persist until removed by account deletion requests or required security retention.',
    ],
  },
  deletion: {
    title: 'Account Deletion Policy',
    updated: 'Effective December 2026',
    paragraphs: [
      'You can permanently delete individual files and folders at any time through Trash to immediately release storage bytes.',
      'To request full account deletion, contact support at rhrfcb@gmail.com or WhatsApp +8801983663673 from your registered contact identity. Verification is required before deletion so nobody else can remove your files.',
      'When an account is deleted, stored files, folders, sessions, and active share links are removed; minimal anonymized billing and immutable security audit entries may be retained solely for fraud prevention and accounting integrity.',
    ],
  },
  cookies: {
    title: 'Cookie & Session Storage Policy',
    updated: 'Effective December 2026',
    paragraphs: [
      'ACNOBASE uses minimal browser storage strictly for functional purposes such as keeping a random device identifier for session security alerts and standard Firebase Authentication state when you use Google Sign-In.',
      'Manual account session tokens are kept strictly in runtime JavaScript memory rather than persistent localStorage or sessionStorage.',
      'ACNOBASE does not run third-party advertising trackers or sell behavioral analytics.',
    ],
  },
};
