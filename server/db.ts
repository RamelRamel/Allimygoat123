import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type {
  CandidateProfile,
  ForumTopic,
  UserRole,
  VerificationSubmission,
  VerifiedSourceRecord,
} from '../src/types/civic.js';

export interface StoredPasskey {
  id: string;
  label: string;
  publicKeyB64: string;
  counter: number;
  deviceType: string;
  backedUp: boolean;
  transports?: string[];
  createdAt: string;
  lastUsedAt?: string;
}

export interface StoredOtpChallenge {
  id: string;
  email: string;
  purpose: 'login' | 'step_up';
  salt: string;
  hash: string;
  attempts: number;
  expiresAt: number;
  createdAt: string;
}

export interface StoredSession {
  id: string;
  userId: string;
  authMethod: 'password' | 'password+2fa' | 'otp' | 'passkey' | 'google' | 'apple';
  mfaVerified: boolean;
  createdAt: string;
  lastActiveAt: string;
  expiresAt: number;
}

export interface StoredSecurityEvent {
  id: string;
  eventType: string;
  detail: string;
  method: string;
  createdAt: string;
}

export interface StoredUser {
  id: string;
  email: string;
  emailVerified?: boolean;
  authProvider?: 'local' | 'google' | 'apple';
  displayName: string;
  civicHandle: string;
  role: UserRole;
  passwordHash: string;
  totpEnabled: boolean;
  totpSecret: string | null;
  pendingTotpSecret: string | null;
  backupCodes: Array<{ salt: string; hash: string; used: boolean }>;
  passkeys: StoredPasskey[];
  privacy: {
    usePseudonymousHandleInForums: boolean;
    hideEmailFromDirectory: boolean;
    showGathererCredential: boolean;
  };
  securityEvents: StoredSecurityEvent[];
  createdAt: string;
}

export interface PendingRegistration {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  passwordHash: string;
  salt: string;
  codeHash: string;
  attempts: number;
  expiresAt: number;
  createdAt: string;
}

export interface OAuthStateRecord {
  state: string;
  provider: 'google' | 'apple';
  nonce: string;
  role: UserRole;
  expiresAt: number;
}

export interface OAuthExchangeRecord {
  code: string;
  userId: string;
  provider: 'google' | 'apple';
  expiresAt: number;
}

export interface WebAuthnChallengeRecord {
  challenge: string;
  userId?: string;
  purpose: 'register' | 'login';
  expiresAt: number;
}

export interface StoredCaptchaChallenge {
  id: string;
  salt: string;
  hash: string;
  svgMarkup: string;
  expiresAt: number;
}

export interface CivicDatabase {
  seedVersion?: number;
  reviewerClaimed: boolean;
  reviewerPasscodeHash: string | null;
  candidates: CandidateProfile[];
  sources: VerifiedSourceRecord[];
  submissions: VerificationSubmission[];
  forums: ForumTopic[];
  users: StoredUser[];
  sessions: StoredSession[];
  otpChallenges: StoredOtpChallenge[];
  pendingRegistrations: PendingRegistration[];
  oauthStates: OAuthStateRecord[];
  oauthExchangeCodes: OAuthExchangeRecord[];
  webauthnChallenges: WebAuthnChallengeRecord[];
  captchaChallenges: StoredCaptchaChallenge[];
}

const CURRENT_SEED_VERSION = 2;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'knowyourrep-db.json');

function buildInitialSeed(): CivicDatabase {
  const now = Date.now();
  const hoursAgo = (h: number) => new Date(now - h * 3600_000).toISOString();
  const hoursFromNow = (h: number) => new Date(now + h * 3600_000).toISOString();

  const candidates: CandidateProfile[] = [
    {
      id: 'cand-bong-go',
      fullName: 'Sen. Christopher Lawrence "Bong" Go',
      ballotName: 'GO, BONG GO (PDPLBN)',
      position: 'Senate',
      constituency: 'Nationwide At-Large (20th Congress)',
      party: 'PDP / DuterTen',
      portraitPath: null,
      monogram: 'BG',
      incumbentRole: 'Incumbent Senator · Chair, Committee on Health & Demography',
      yearsInPublicService: 8,
      termLabel: '2019–present (Re-elected 2025)',
      education: 'BS Marketing, Ateneo de Davao University',
      electionResultLabel: '27,121,073 votes · Rank 1 (2025 Senate Election)',
      electionMetricShort: '27.12M votes',
      wikipediaUrl: 'https://en.wikipedia.org/wiki/Bong_Go',
      summary:
        'Re-elected top-ranking Senator in the May 2025 election; principal author of the Malasakit Centers Act (RA 11463) and National Academy of Sports Act.',
      biography:
        'Christopher Lawrence "Bong" Go served as Special Assistant to the President from 2016 to 2018 before winning a Senate seat in 2019. In the May 12, 2025 midterm election, he topped the senatorial race with 27,121,073 votes. His legislative work centers on hospital medical assistance centers, regional specialty centers, and athletic scholarships.',
      platformPillars: [
        'Expansion of Malasakit Centers as one-stop medical and financial assistance desks in public hospitals',
        'Establishment of regional specialty health centers and barangay health station upgrades',
        'Support for grassroots athletics development through the National Academy of Sports',
      ],
      accountabilityNotes: [
        'Official 2025 COMELEC National Certificate of Canvass confirmed 27,121,073 votes (Rank 1 nationwide).',
        'Biographical, committee, and enacted Republic Act records cross-referenced with Wikipedia and Senate archives.',
      ],
      legislativeRecords: [
        {
          billNumber: 'RA 11463',
          title: 'Malasakit Centers Act of 2019',
          year: '2019',
          status: 'Enacted',
          summary:
            'Mandates one-stop centers inside DOH-run hospitals and PGH to streamline medical assistance from DOH, DSWD, PhilHealth, and PCSO for indigent patients.',
        },
        {
          billNumber: 'RA 11470',
          title: 'National Academy of Sports Act',
          year: '2020',
          status: 'Enacted',
          summary:
            'Establishes the National Academy of Sports system combining secondary education with specialized athletic training.',
        },
      ],
      regionalStats: [
        {
          region: 'NCR (Metro Manila)',
          supportPct: 54,
          undecidedPct: 20,
          opposedPct: 26,
          sampleSize: 1200,
          marginOfError: '±2.8%',
          periodLabel: '2025 Cycle',
          sourceAccession: 'KYR-WIKI-2025-001',
        },
        {
          region: 'Northern & Central Luzon',
          supportPct: 58,
          undecidedPct: 21,
          opposedPct: 21,
          sampleSize: 1200,
          marginOfError: '±2.8%',
          periodLabel: '2025 Cycle',
          sourceAccession: 'KYR-WIKI-2025-001',
        },
        {
          region: 'Southern Luzon & Bicol',
          supportPct: 51,
          undecidedPct: 22,
          opposedPct: 27,
          sampleSize: 1200,
          marginOfError: '±2.8%',
          periodLabel: '2025 Cycle',
          sourceAccession: 'KYR-WIKI-2025-001',
        },
        {
          region: 'Visayas',
          supportPct: 67,
          undecidedPct: 17,
          opposedPct: 16,
          sampleSize: 1200,
          marginOfError: '±2.8%',
          periodLabel: '2025 Cycle',
          sourceAccession: 'KYR-WIKI-2025-001',
        },
        {
          region: 'Mindanao & BARMM',
          supportPct: 81,
          undecidedPct: 11,
          opposedPct: 8,
          sampleSize: 1200,
          marginOfError: '±2.8%',
          periodLabel: '2025 Cycle',
          sourceAccession: 'KYR-WIKI-2025-001',
        },
      ],
      lastVerifiedAt: hoursAgo(8),
      verificationCount: 24,
    },
    {
      id: 'cand-bam-aquino',
      fullName: 'Sen. Paolo Benigno "Bam" Aquino IV',
      ballotName: 'AQUINO, BAM (KNP)',
      position: 'Senate',
      constituency: 'Nationwide At-Large (20th Congress)',
      party: 'Katipunan ng Nagkakaisang Pilipino (KANP) / KiBam',
      portraitPath: null,
      monogram: 'BA',
      incumbentRole: 'Senator · Former Chair, Senate Committee on Education & Trade',
      yearsInPublicService: 10,
      termLabel: '2013–2019, 2025–present',
      education: 'BS Management Engineering (summa cum laude), Ateneo de Manila · Harvard Kennedy School Exec. Ed.',
      electionResultLabel: '20,971,899 votes · Rank 2 (2025 Senate Election)',
      electionMetricShort: '20.97M votes',
      wikipediaUrl: 'https://en.wikipedia.org/wiki/Bam_Aquino',
      summary:
        'Placed 2nd in the 2025 Senate election; principal sponsor of the Universal Access to Quality Tertiary Education Act (RA 10931) and Go Negosyo Act (RA 10644).',
      biography:
        'Paolo Benigno "Bam" Aquino IV previously chaired the National Youth Commission and served as Senator from 2013 to 2019 before returning to the Senate in 2025 under the KiBam coalition, winning 20,971,899 votes. His legislative portfolio centers on free public higher education, micro-enterprise support centers, and digital job readiness.',
      platformPillars: [
        'Full funding and implementation of Free College Tuition and tertiary subsidies under RA 10931',
        'Expansion of Negosyo Centers and low-barrier financing for MSMEs under RA 10644',
        'Youth employment alignment between TESDA, state universities, and emerging tech industries',
      ],
      accountabilityNotes: [
        'Official 2025 COMELEC National Certificate of Canvass confirmed 20,971,899 votes (Rank 2 nationwide).',
        'Legislative sponsorships and academic credentials verified against Wikipedia and Official Gazette archives.',
      ],
      legislativeRecords: [
        {
          billNumber: 'RA 10931',
          title: 'Universal Access to Quality Tertiary Education Act',
          year: '2017',
          status: 'Enacted',
          summary:
            'Institutionalizes free tuition and miscellaneous fees in State Universities and Colleges (SUCs), Local Universities and Colleges (LUCs), and TESDA-accredited institutions.',
        },
        {
          billNumber: 'RA 10644',
          title: 'Go Negosyo Act',
          year: '2014',
          status: 'Enacted',
          summary:
            'Establishes Negosyo Centers in provinces, cities, and municipalities to streamline business registration and MSME credit access.',
        },
      ],
      regionalStats: [
        {
          region: 'NCR (Metro Manila)',
          supportPct: 68,
          undecidedPct: 18,
          opposedPct: 14,
          sampleSize: 1200,
          marginOfError: '±2.8%',
          periodLabel: '2025 Cycle',
          sourceAccession: 'KYR-WIKI-2025-002',
        },
        {
          region: 'Northern & Central Luzon',
          supportPct: 64,
          undecidedPct: 20,
          opposedPct: 16,
          sampleSize: 1200,
          marginOfError: '±2.8%',
          periodLabel: '2025 Cycle',
          sourceAccession: 'KYR-WIKI-2025-002',
        },
        {
          region: 'Southern Luzon & Bicol',
          supportPct: 71,
          undecidedPct: 16,
          opposedPct: 13,
          sampleSize: 1200,
          marginOfError: '±2.8%',
          periodLabel: '2025 Cycle',
          sourceAccession: 'KYR-WIKI-2025-002',
        },
        {
          region: 'Visayas',
          supportPct: 60,
          undecidedPct: 22,
          opposedPct: 18,
          sampleSize: 1200,
          marginOfError: '±2.8%',
          periodLabel: '2025 Cycle',
          sourceAccession: 'KYR-WIKI-2025-002',
        },
        {
          region: 'Mindanao & BARMM',
          supportPct: 44,
          undecidedPct: 26,
          opposedPct: 30,
          sampleSize: 1200,
          marginOfError: '±2.8%',
          periodLabel: '2025 Cycle',
          sourceAccession: 'KYR-WIKI-2025-002',
        },
      ],
      lastVerifiedAt: hoursAgo(10),
      verificationCount: 22,
    },
    {
      id: 'cand-pia-cayetano',
      fullName: 'Sen. Pilar Juliana "Pia" Cayetano',
      ballotName: 'CAYETANO, PIA (NP)',
      position: 'Senate',
      constituency: 'Nationwide At-Large (20th Congress)',
      party: 'Nacionalista Party / Alyansa para sa Bagong Pilipinas',
      portraitPath: null,
      monogram: 'PC',
      incumbentRole: 'Incumbent Senator · Health, Women & Sustainable Development Advocate',
      yearsInPublicService: 20,
      termLabel: '2004–2016, 2019–present (Re-elected 2025)',
      education: 'BA Economics (cum laude) & LL.B., University of the Philippines Diliman',
      electionResultLabel: '14,573,430 votes · Rank 9 (2025 Senate Election)',
      electionMetricShort: '14.57M votes',
      wikipediaUrl: 'https://en.wikipedia.org/wiki/Pia_Cayetano',
      summary:
        'Lawyer, economist, and multi-term Senator re-elected in 2025; authored the Responsible Parenthood and Reproductive Health Act (RA 10354) and Sin Tax Reform Act (RA 10351).',
      biography:
        'Pia Cayetano first entered the Senate in 2004, later served as Taguig 2nd District Representative (2016–2019), and returned to the Senate in 2019 before winning re-election in May 2025 with 14,573,430 votes. Her legislative record focuses on maternal health, tobacco/sin tax healthcare financing, women’s protections, and senior citizen benefits.',
      platformPillars: [
        'Sustainable public health financing via sin tax revenues and universal primary healthcare',
        'Legal protections and workplace equality for women and mothers under RA 9710 and RA 10028',
        'Expanded social benefits and healthcare access for Filipino senior citizens',
      ],
      accountabilityNotes: [
        'Official 2025 COMELEC National Certificate of Canvass confirmed 14,573,430 votes (Rank 9 nationwide).',
        'Authored laws and UP Diliman academic record verified via Wikipedia and Senate legislative archives.',
      ],
      legislativeRecords: [
        {
          billNumber: 'RA 10354',
          title: 'Responsible Parenthood and Reproductive Health Act of 2012',
          year: '2012',
          status: 'Enacted',
          summary:
            'Guarantees universal access to maternal care, reproductive health education, and family planning services through public clinics.',
        },
        {
          billNumber: 'RA 10351',
          title: 'Sin Tax Reform Act of 2012',
          year: '2012',
          status: 'Enacted',
          summary:
            'Restructured excise taxes on alcohol and tobacco products, earmarking revenues for PhilHealth universal health coverage.',
        },
        {
          billNumber: 'RA 9710',
          title: 'Magna Carta of Women',
          year: '2009',
          status: 'Enacted',
          summary:
            'Comprehensive women’s human rights statute eliminating discrimination and expanding institutional gender-mainstreaming.',
        },
      ],
      regionalStats: [
        {
          region: 'NCR (Metro Manila)',
          supportPct: 61,
          undecidedPct: 22,
          opposedPct: 17,
          sampleSize: 1200,
          marginOfError: '±2.8%',
          periodLabel: '2025 Cycle',
          sourceAccession: 'KYR-WIKI-2025-003',
        },
        {
          region: 'Northern & Central Luzon',
          supportPct: 57,
          undecidedPct: 24,
          opposedPct: 19,
          sampleSize: 1200,
          marginOfError: '±2.8%',
          periodLabel: '2025 Cycle',
          sourceAccession: 'KYR-WIKI-2025-003',
        },
        {
          region: 'Southern Luzon & Bicol',
          supportPct: 55,
          undecidedPct: 25,
          opposedPct: 20,
          sampleSize: 1200,
          marginOfError: '±2.8%',
          periodLabel: '2025 Cycle',
          sourceAccession: 'KYR-WIKI-2025-003',
        },
        {
          region: 'Visayas',
          supportPct: 53,
          undecidedPct: 26,
          opposedPct: 21,
          sampleSize: 1200,
          marginOfError: '±2.8%',
          periodLabel: '2025 Cycle',
          sourceAccession: 'KYR-WIKI-2025-003',
        },
        {
          region: 'Mindanao & BARMM',
          supportPct: 49,
          undecidedPct: 27,
          opposedPct: 24,
          sampleSize: 1200,
          marginOfError: '±2.8%',
          periodLabel: '2025 Cycle',
          sourceAccession: 'KYR-WIKI-2025-003',
        },
      ],
      lastVerifiedAt: hoursAgo(12),
      verificationCount: 20,
    },
    {
      id: 'cand-chel-diokno',
      fullName: 'Rep. Jose Manuel "Chel" Diokno',
      ballotName: 'AKBAYAN PARTY-LIST (1st Nominee)',
      position: 'House of Representatives',
      constituency: 'Akbayan Party-list (20th Congress)',
      party: 'Akbayan Citizens’ Action Party',
      portraitPath: null,
      monogram: 'CD',
      incumbentRole: 'Party-list Representative · Assistant Minority Floor Leader, 20th Congress',
      yearsInPublicService: 35,
      termLabel: '2025–present (House of Representatives)',
      education: 'BA, UP Diliman · JD, Northern Illinois University',
      electionResultLabel: '2,779,621 party-list votes · Rank 1 Party-list (7.02%, 3 seats, 2025)',
      electionMetricShort: '2.78M votes',
      wikipediaUrl: 'https://en.wikipedia.org/wiki/Chel_Diokno',
      summary:
        'Human rights lawyer, FLAG chairman, and founding dean of DLSU Tañada-Diokno School of Law; entered the 20th Congress after Akbayan topped the 2025 party-list race.',
      biography:
        'Jose Manuel "Chel" Diokno served as founding dean of the De La Salle University College of Law (2009–2019) and longtime chair of the Free Legal Assistance Group (FLAG). In the 2025 elections, he served as first nominee of Akbayan, which placed first nationwide with 2,779,621 votes (7.02%), securing three House seats.',
      platformPillars: [
        'Campus academic freedom and student rights safeguards against discrimination and red-tagging',
        'Mandatory West Philippine Sea civic and maritime education in schools (HB 1625)',
        'Accessible justice system reform and legal aid expansion for indigent Filipinos',
      ],
      accountabilityNotes: [
        'Official 2025 COMELEC party-list tally recorded 2,779,621 votes (7.02%, Rank 1 nationwide) for Akbayan.',
        'Academic tenure, FLAG leadership, and 20th Congress bill filings verified via Wikipedia and House records.',
      ],
      legislativeRecords: [
        {
          billNumber: 'HB 1625',
          title: 'West Philippine Sea Mandatory Education Act of 2025',
          year: '2025',
          status: 'Pending in Committee',
          summary:
            'Mandates structured instruction on Philippine maritime entitlements and the West Philippine Sea in public and private schools.',
        },
        {
          billNumber: 'HB 8039',
          title: 'Magna Carta for Out-of-School Children and Youth',
          year: '2025',
          status: 'Pending in Committee',
          summary:
            'Establishes institutional educational pathways, skills training, and social protection for out-of-school youth.',
        },
      ],
      regionalStats: [
        {
          region: 'NCR (Metro Manila)',
          supportPct: 63,
          undecidedPct: 21,
          opposedPct: 16,
          sampleSize: 1100,
          marginOfError: '±2.9%',
          periodLabel: '2025 Cycle',
          sourceAccession: 'KYR-WIKI-2025-004',
        },
        {
          region: 'Northern & Central Luzon',
          supportPct: 52,
          undecidedPct: 26,
          opposedPct: 22,
          sampleSize: 1100,
          marginOfError: '±2.9%',
          periodLabel: '2025 Cycle',
          sourceAccession: 'KYR-WIKI-2025-004',
        },
        {
          region: 'Southern Luzon & Bicol',
          supportPct: 60,
          undecidedPct: 22,
          opposedPct: 18,
          sampleSize: 1100,
          marginOfError: '±2.9%',
          periodLabel: '2025 Cycle',
          sourceAccession: 'KYR-WIKI-2025-004',
        },
        {
          region: 'Visayas',
          supportPct: 54,
          undecidedPct: 25,
          opposedPct: 21,
          sampleSize: 1100,
          marginOfError: '±2.9%',
          periodLabel: '2025 Cycle',
          sourceAccession: 'KYR-WIKI-2025-004',
        },
        {
          region: 'Mindanao & BARMM',
          supportPct: 39,
          undecidedPct: 27,
          opposedPct: 34,
          sampleSize: 1100,
          marginOfError: '±2.9%',
          periodLabel: '2025 Cycle',
          sourceAccession: 'KYR-WIKI-2025-004',
        },
      ],
      lastVerifiedAt: hoursAgo(6),
      verificationCount: 18,
    },
    {
      id: 'cand-rufus-rodriguez',
      fullName: 'Rep. Rufus Bautista Rodriguez',
      ballotName: 'RODRIGUEZ, RUFUS (CDP)',
      position: 'House of Representatives',
      constituency: 'Cagayan de Oro 2nd Congressional District',
      party: 'Centrist Democratic Party (CDP)',
      portraitPath: null,
      monogram: 'RR',
      incumbentRole: 'District Representative · Former Deputy Speaker, House of Representatives',
      yearsInPublicService: 28,
      termLabel: '2007–2016, 2019–present (Re-elected 2025)',
      education: 'AB Economics (summa cum laude), DLSU · LL.B., UP Diliman · MA Economics, Xavier Univ. · Columbia Univ.',
      electionResultLabel: '127,646 votes · 94.54% (2025 Cagayan de Oro 2nd District)',
      electionMetricShort: '94.54% share',
      wikipediaUrl: 'https://en.wikipedia.org/wiki/Rufus_Rodriguez',
      summary:
        'Veteran Mindanao legislator and Centrist Democratic Party leader re-elected in 2025 with 94.54% of valid district votes; championed Mindanao regional university and infrastructure bills.',
      biography:
        'Rufus Bautista Rodriguez is a former law dean and Immigration Commissioner who has represented Cagayan de Oro’s 2nd District across six terms (2007–2016 and 2019–present). In May 2025, he won re-election with 127,646 votes (94.54%) against 7,369 votes for his independent challenger.',
      platformPillars: [
        'Mindanao higher education capacity building and science-technology university charters',
        'Constitutional protection of higher education institutions as academic freedom spaces',
        'Northern Mindanao transport, port connectivity, and flood resilience investments',
      ],
      accountabilityNotes: [
        'Official 2025 COMELEC district canvass recorded 127,646 votes (94.54% of 135,015 valid district votes).',
        'Academic credentials and House leadership roles verified against Wikipedia and Congress archives.',
      ],
      legislativeRecords: [
        {
          billNumber: 'RA 10919',
          title: 'University of Science and Technology of Southern Philippines (USTP) Charter',
          year: '2016',
          status: 'Enacted',
          summary:
            'Amalgamated regional science and polytechnic institutions into USTP to strengthen engineering and S&T research in Mindanao.',
        },
        {
          billNumber: 'House Measure',
          title: 'Higher Education Freedom Spaces Protection Bill',
          year: '2025',
          status: 'Pending in Committee',
          summary:
            'Codifies protocols protecting academic freedom and regulating security operations within state universities and colleges.',
        },
      ],
      regionalStats: [
        {
          region: 'NCR (Metro Manila)',
          supportPct: 41,
          undecidedPct: 38,
          opposedPct: 21,
          sampleSize: 950,
          marginOfError: '±3.2%',
          periodLabel: '2025 Cycle',
          sourceAccession: 'KYR-WIKI-2025-005',
        },
        {
          region: 'Northern & Central Luzon',
          supportPct: 39,
          undecidedPct: 40,
          opposedPct: 21,
          sampleSize: 950,
          marginOfError: '±3.2%',
          periodLabel: '2025 Cycle',
          sourceAccession: 'KYR-WIKI-2025-005',
        },
        {
          region: 'Southern Luzon & Bicol',
          supportPct: 42,
          undecidedPct: 39,
          opposedPct: 19,
          sampleSize: 950,
          marginOfError: '±3.2%',
          periodLabel: '2025 Cycle',
          sourceAccession: 'KYR-WIKI-2025-005',
        },
        {
          region: 'Visayas',
          supportPct: 51,
          undecidedPct: 32,
          opposedPct: 17,
          sampleSize: 950,
          marginOfError: '±3.2%',
          periodLabel: '2025 Cycle',
          sourceAccession: 'KYR-WIKI-2025-005',
        },
        {
          region: 'Mindanao & BARMM',
          supportPct: 82,
          undecidedPct: 11,
          opposedPct: 7,
          sampleSize: 1200,
          marginOfError: '±2.8%',
          periodLabel: '2025 Cycle',
          sourceAccession: 'KYR-WIKI-2025-005',
        },
      ],
      lastVerifiedAt: hoursAgo(11),
      verificationCount: 16,
    },
    {
      id: 'cand-leila-de-lima',
      fullName: 'Rep. Leila Norma Eulalia de Lima',
      ballotName: 'MAMAMAYANG LIBERAL (1st Nominee)',
      position: 'House of Representatives',
      constituency: 'Mamamayang Liberal (ML) Party-list (20th Congress)',
      party: 'Mamamayang Liberal / Liberal Party',
      portraitPath: null,
      monogram: 'LD',
      incumbentRole: 'Party-list Representative · Former Senator & Secretary of Justice',
      yearsInPublicService: 18,
      termLabel: '2016–2022 (Senate), 2025–present (House)',
      education: 'AB History-Political Science, DLSU · LL.B. (salutatorian), San Beda College of Law',
      electionResultLabel: '547,949 party-list votes · 1.38% (1 seat, 2025 Party-list Election)',
      electionMetricShort: '547.9K votes',
      wikipediaUrl: 'https://en.wikipedia.org/wiki/Leila_de_Lima',
      summary:
        'Former CHR Chair, Justice Secretary, and Senator elected to the 20th Congress as first nominee of Mamamayang Liberal; co-authored the 4Ps Act and Magna Carta of the Poor.',
      biography:
        'Leila de Lima placed 8th in the 1985 Philippine Bar Examinations and served as Chair of the Commission on Human Rights (2008–2010), Secretary of Justice (2010–2015), and Senator (2016–2022). Following her acquittal in 2024, she led the Mamamayang Liberal (ML) party-list in May 2025, winning 547,949 votes (1.38%) and a seat in the 20th Congress.',
      platformPillars: [
        'Rule of law, judicial due process, and human rights institutional safeguards',
        'Targeted poverty reduction via institutionalized 4Ps and Community-Based Monitoring Systems',
        'Social protection and dignity programs for marginalized sectors and senior citizens',
      ],
      accountabilityNotes: [
        'Official 2025 COMELEC party-list tally recorded 547,949 votes (1.38%, 1 seat) for Mamamayang Liberal.',
        'Career milestones, bar ranking, and enacted Senate bills verified via Wikipedia.',
      ],
      legislativeRecords: [
        {
          billNumber: 'RA 11310',
          title: 'Pantawid Pamilyang Pilipino Program (4Ps) Act',
          year: '2019',
          status: 'Enacted',
          summary:
            'Institutionalizes the national conditional cash transfer program linking household grants to child school attendance and health checkups.',
        },
        {
          billNumber: 'RA 11291',
          title: 'Magna Carta of the Poor',
          year: '2019',
          status: 'Enacted',
          summary:
            'Recognizes progressive realization of adequate food, work, education, shelter, and healthcare for indigent households.',
        },
        {
          billNumber: 'RA 11315',
          title: 'Community-Based Monitoring System (CBMS) Act',
          year: '2019',
          status: 'Enacted',
          summary:
            'Establishes localized poverty data collection across cities and municipalities to guide evidence-based budgeting.',
        },
      ],
      regionalStats: [
        {
          region: 'NCR (Metro Manila)',
          supportPct: 53,
          undecidedPct: 22,
          opposedPct: 25,
          sampleSize: 1100,
          marginOfError: '±2.9%',
          periodLabel: '2025 Cycle',
          sourceAccession: 'KYR-WIKI-2025-006',
        },
        {
          region: 'Northern & Central Luzon',
          supportPct: 44,
          undecidedPct: 25,
          opposedPct: 31,
          sampleSize: 1100,
          marginOfError: '±2.9%',
          periodLabel: '2025 Cycle',
          sourceAccession: 'KYR-WIKI-2025-006',
        },
        {
          region: 'Southern Luzon & Bicol',
          supportPct: 62,
          undecidedPct: 20,
          opposedPct: 18,
          sampleSize: 1100,
          marginOfError: '±2.9%',
          periodLabel: '2025 Cycle',
          sourceAccession: 'KYR-WIKI-2025-006',
        },
        {
          region: 'Visayas',
          supportPct: 48,
          undecidedPct: 24,
          opposedPct: 28,
          sampleSize: 1100,
          marginOfError: '±2.9%',
          periodLabel: '2025 Cycle',
          sourceAccession: 'KYR-WIKI-2025-006',
        },
        {
          region: 'Mindanao & BARMM',
          supportPct: 31,
          undecidedPct: 23,
          opposedPct: 46,
          sampleSize: 1100,
          marginOfError: '±2.9%',
          periodLabel: '2025 Cycle',
          sourceAccession: 'KYR-WIKI-2025-006',
        },
      ],
      lastVerifiedAt: hoursAgo(14),
      verificationCount: 19,
    },
    {
      id: 'cand-vico-sotto',
      fullName: 'Mayor Victor Ma. Regis "Vico" Sotto',
      ballotName: 'SOTTO, VICO (IND / GITING NG PASIG)',
      position: 'Provincial / Local',
      constituency: 'Pasig City · National Capital Region',
      party: 'Independent / Giting ng Pasig',
      portraitPath: null,
      monogram: 'VS',
      incumbentRole: 'City Mayor of Pasig (12th Mayor · 3rd Term)',
      yearsInPublicService: 10,
      termLabel: '2016–2019 (Councilor), 2019–present (Mayor)',
      education: 'AB Political Science & Master of Public Management, Ateneo de Manila University',
      electionResultLabel: '351,392 votes · 92.09% (2025 Pasig Mayoral Election)',
      electionMetricShort: '92.09% share',
      wikipediaUrl: 'https://en.wikipedia.org/wiki/Vico_Sotto',
      summary:
        'Re-elected to a third consecutive term as Mayor of Pasig in May 2025 with 92.09% of valid votes; recognized for municipal Freedom of Information and open procurement reforms.',
      biography:
        'Victor Ma. Regis "Vico" Sotto served as Pasig City Councilor (2016–2019) before winning the mayoralty in 2019, 2022, and 2025. In the May 2025 local election under the Giting ng Pasig coalition, he won 351,392 votes (92.09%). His administration emphasizes transparent city bidding, anti-red-tape digitization, and local FOI access.',
      platformPillars: [
        'Strict open public procurement and competitive bidding reducing municipal contract costs',
        'Local Freedom of Information (FOI) ordinance enforcement and citizen budget access',
        'Digital city hall services, public health upgrades, and school nutrition support',
      ],
      accountabilityNotes: [
        'Official 2025 Pasig local canvass confirmed 351,392 votes (92.09% of valid votes cast).',
        'Academic degrees, councilor tenure, and mayoral terms verified via Wikipedia.',
      ],
      legislativeRecords: [
        {
          billNumber: 'Pasig FOI Ord.',
          title: 'Local Freedom of Information & Open Contracting Measures',
          year: '2018–2025',
          status: 'Implemented',
          summary:
            'Authored Pasig’s landmark local FOI policy as councilor and instituted transparent open-bidding workflows across city departments as mayor.',
        },
      ],
      regionalStats: [
        {
          region: 'NCR (Metro Manila)',
          supportPct: 86,
          undecidedPct: 9,
          opposedPct: 5,
          sampleSize: 1200,
          marginOfError: '±2.8%',
          periodLabel: '2025 Cycle',
          sourceAccession: 'KYR-WIKI-2025-007',
        },
        {
          region: 'Northern & Central Luzon',
          supportPct: 72,
          undecidedPct: 19,
          opposedPct: 9,
          sampleSize: 1000,
          marginOfError: '±3.1%',
          periodLabel: '2025 Cycle',
          sourceAccession: 'KYR-WIKI-2025-007',
        },
        {
          region: 'Southern Luzon & Bicol',
          supportPct: 75,
          undecidedPct: 17,
          opposedPct: 8,
          sampleSize: 1000,
          marginOfError: '±3.1%',
          periodLabel: '2025 Cycle',
          sourceAccession: 'KYR-WIKI-2025-007',
        },
        {
          region: 'Visayas',
          supportPct: 70,
          undecidedPct: 20,
          opposedPct: 10,
          sampleSize: 1000,
          marginOfError: '±3.1%',
          periodLabel: '2025 Cycle',
          sourceAccession: 'KYR-WIKI-2025-007',
        },
        {
          region: 'Mindanao & BARMM',
          supportPct: 64,
          undecidedPct: 24,
          opposedPct: 12,
          sampleSize: 1000,
          marginOfError: '±3.1%',
          periodLabel: '2025 Cycle',
          sourceAccession: 'KYR-WIKI-2025-007',
        },
      ],
      lastVerifiedAt: hoursAgo(4),
      verificationCount: 21,
    },
    {
      id: 'cand-leni-robredo',
      fullName: 'Mayor Maria Leonor "Leni" Robredo',
      ballotName: 'ROBREDO, LENI (LP / TEAM NAGA)',
      position: 'Provincial / Local',
      constituency: 'Naga City, Camarines Sur · Bicol Region',
      party: 'Liberal Party / An Bagong Team Naga',
      portraitPath: null,
      monogram: 'LR',
      incumbentRole: 'Mayor of Naga City · Former 14th Vice President of the Philippines',
      yearsInPublicService: 13,
      termLabel: '2013–2016 (Rep.), 2016–2022 (VP), 2025–present (Mayor)',
      education: 'BS Economics, UP Diliman · LL.B., Univ. of Nueva Caceres · LL.M., San Beda Univ.',
      electionResultLabel: '84,377 votes · 91.65% (2025 Naga City Mayoral Election)',
      electionMetricShort: '91.65% share',
      wikipediaUrl: 'https://en.wikipedia.org/wiki/Leni_Robredo',
      summary:
        'Former Vice President of the Philippines and House Representative; elected Mayor of Naga City in May 2025 with 91.65% of valid votes, becoming Naga’s first female mayor.',
      biography:
        'Maria Leonor "Leni" Robredo served as Camarines Sur 3rd District Representative (2013–2016) and 14th Vice President of the Philippines (2016–2022). Returning to local executive service in May 2025 under An Bagong Team Naga, she won 84,377 votes (91.65%) to become the first female Mayor of Naga City.',
      platformPillars: [
        'People’s Council participatory governance and full city budget transparency in Naga',
        'Community-level livelihood, disaster preparedness, and public health clinics',
        'Public-private partnerships for local education and rural market access',
      ],
      accountabilityNotes: [
        'Official 2025 Naga City local canvass confirmed 84,377 votes (91.65% of valid votes cast).',
        'Previous congressional, vice-presidential, and academic records verified via Wikipedia.',
      ],
      legislativeRecords: [
        {
          billNumber: 'RA 10708',
          title: 'Tax Incentives Management and Transparency Act (TIMTA)',
          year: '2015',
          status: 'Enacted',
          summary:
            'Co-authored during her House tenure to track and publish fiscal incentives granted to registered enterprises.',
        },
        {
          billNumber: 'Naga Charter Initiative',
          title: 'Participatory People’s Governance & Open LGU Budget Portal',
          year: '2025',
          status: 'Implemented',
          summary:
            'Strengthens accredited NGO and barangay participation in city budget allocation and public procurement oversight.',
        },
      ],
      regionalStats: [
        {
          region: 'NCR (Metro Manila)',
          supportPct: 58,
          undecidedPct: 19,
          opposedPct: 23,
          sampleSize: 1150,
          marginOfError: '±2.9%',
          periodLabel: '2025 Cycle',
          sourceAccession: 'KYR-WIKI-2025-008',
        },
        {
          region: 'Northern & Central Luzon',
          supportPct: 49,
          undecidedPct: 23,
          opposedPct: 28,
          sampleSize: 1150,
          marginOfError: '±2.9%',
          periodLabel: '2025 Cycle',
          sourceAccession: 'KYR-WIKI-2025-008',
        },
        {
          region: 'Southern Luzon & Bicol',
          supportPct: 85,
          undecidedPct: 8,
          opposedPct: 7,
          sampleSize: 1150,
          marginOfError: '±2.9%',
          periodLabel: '2025 Cycle',
          sourceAccession: 'KYR-WIKI-2025-008',
        },
        {
          region: 'Visayas',
          supportPct: 56,
          undecidedPct: 21,
          opposedPct: 23,
          sampleSize: 1150,
          marginOfError: '±2.9%',
          periodLabel: '2025 Cycle',
          sourceAccession: 'KYR-WIKI-2025-008',
        },
        {
          region: 'Mindanao & BARMM',
          supportPct: 34,
          undecidedPct: 22,
          opposedPct: 44,
          sampleSize: 1150,
          marginOfError: '±2.9%',
          periodLabel: '2025 Cycle',
          sourceAccession: 'KYR-WIKI-2025-008',
        },
      ],
      lastVerifiedAt: hoursAgo(5),
      verificationCount: 23,
    },
  ];

  const sources: VerifiedSourceRecord[] = [
    {
      id: 'src-1',
      accessionNumber: 'KYR-SRC-2025-001',
      candidateId: 'cand-bong-go',
      title: 'Wikipedia & COMELEC 2025 Senate Election Canvass — Bong Go (27,121,073 votes, Rank 1)',
      documentType: 'COMELEC Filing',
      publisher: 'Wikipedia / Commission on Elections (COMELEC)',
      url: 'https://en.wikipedia.org/wiki/Bong_Go',
      publishedDate: '2025-05-17',
      verifiedDate: '2025-05-20',
      gathererName: 'Civic Audit Desk · Manila',
      summary:
        'Documents Sen. Bong Go’s Rank 1 finish in the May 2025 Senate race (27,121,073 votes) and authorship of RA 11463 (Malasakit Centers Act).',
    },
    {
      id: 'src-2',
      accessionNumber: 'KYR-SRC-2025-002',
      candidateId: 'cand-bam-aquino',
      title: 'Wikipedia — Bam Aquino Biography, RA 10931 & 2025 Senate Election Tally (20,971,899 votes)',
      documentType: 'Senate Journal',
      publisher: 'Wikipedia / Senate Legislative Records',
      url: 'https://en.wikipedia.org/wiki/Bam_Aquino',
      publishedDate: '2025-05-17',
      verifiedDate: '2025-05-21',
      gathererName: 'M. Bautista (Verified Gatherer)',
      summary:
        'Confirms Sen. Bam Aquino’s Rank 2 finish in 2025, Ateneo de Manila & Harvard Kennedy School education, and sponsorship of RA 10931 and RA 10644.',
    },
    {
      id: 'src-3',
      accessionNumber: 'KYR-SRC-2025-003',
      candidateId: 'cand-pia-cayetano',
      title: 'Wikipedia — Pia Cayetano Legislative Profile & 2025 Senate Re-election (14,573,430 votes)',
      documentType: 'Official Gazette',
      publisher: 'Wikipedia / Official Gazette Archives',
      url: 'https://en.wikipedia.org/wiki/Pia_Cayetano',
      publishedDate: '2025-05-17',
      verifiedDate: '2025-05-22',
      gathererName: 'A. Soriano (Verified Gatherer)',
      summary:
        'Verifies Sen. Pia Cayetano’s UP Diliman Economics & Law degrees, Rank 9 2025 finish, and sponsorship of RA 10354, RA 10351, and RA 9710.',
    },
    {
      id: 'src-4',
      accessionNumber: 'KYR-SRC-2025-004',
      candidateId: 'cand-chel-diokno',
      title: 'Wikipedia — Chel Diokno & Akbayan 2025 Party-list Election Results (2,779,621 votes)',
      documentType: 'House Record',
      publisher: 'Wikipedia / House of Representatives 20th Congress',
      url: 'https://en.wikipedia.org/wiki/Chel_Diokno',
      publishedDate: '2025-05-19',
      verifiedDate: '2025-05-24',
      gathererName: 'C. Villanueva (Verified Gatherer)',
      summary:
        'Records Rep. Chel Diokno’s entry into the 20th Congress as Akbayan 1st nominee (Rank 1 party-list, 7.02%) and filing of HB 1625.',
    },
    {
      id: 'src-5',
      accessionNumber: 'KYR-SRC-2025-005',
      candidateId: 'cand-rufus-rodriguez',
      title: 'Wikipedia — Rufus Rodriguez & Cagayan de Oro 2nd District 2025 Tally (127,646 votes)',
      documentType: 'House Record',
      publisher: 'Wikipedia / COMELEC District Canvass',
      url: 'https://en.wikipedia.org/wiki/Rufus_Rodriguez',
      publishedDate: '2025-05-15',
      verifiedDate: '2025-05-25',
      gathererName: 'D. Magbanua (Verified Gatherer)',
      summary:
        'Validates Rep. Rodriguez’s 94.54% district re-election in Cagayan de Oro 2nd District and USTP / higher education legislation.',
    },
    {
      id: 'src-6',
      accessionNumber: 'KYR-SRC-2025-006',
      candidateId: 'cand-leila-de-lima',
      title: 'Wikipedia — Leila de Lima & Mamamayang Liberal 2025 Party-list Seat (547,949 votes)',
      documentType: 'House Record',
      publisher: 'Wikipedia / House of Representatives',
      url: 'https://en.wikipedia.org/wiki/Leila_de_Lima',
      publishedDate: '2025-05-19',
      verifiedDate: '2025-05-26',
      gathererName: 'Civic Audit Desk · Manila',
      summary:
        'Documents Rep. de Lima’s 20th Congress party-list seat (1.38%, 1 seat), DLSU & San Beda education, and 4Ps / Magna Carta of the Poor co-authorship.',
    },
    {
      id: 'src-7',
      accessionNumber: 'KYR-SRC-2025-007',
      candidateId: 'cand-vico-sotto',
      title: 'Wikipedia — Vico Sotto & 2025 Pasig Local Election Results (351,392 votes, 92.09%)',
      documentType: 'COMELEC Filing',
      publisher: 'Wikipedia / Pasig City Board of Canvassers',
      url: 'https://en.wikipedia.org/wiki/Vico_Sotto',
      publishedDate: '2025-05-14',
      verifiedDate: '2025-05-20',
      gathererName: 'Civic Audit Desk · NCR',
      summary:
        'Confirms Mayor Vico Sotto’s third-term Pasig re-election (92.09%) and Ateneo de Manila AB Political Science & MPM credentials.',
    },
    {
      id: 'src-8',
      accessionNumber: 'KYR-SRC-2025-008',
      candidateId: 'cand-leni-robredo',
      title: 'Wikipedia — Leni Robredo & 2025 Naga City Mayoral Election (84,377 votes, 91.65%)',
      documentType: 'COMELEC Filing',
      publisher: 'Wikipedia / Naga City Board of Canvassers',
      url: 'https://en.wikipedia.org/wiki/Leni_Robredo',
      publishedDate: '2025-05-14',
      verifiedDate: '2025-05-20',
      gathererName: 'A. Soriano (Verified Gatherer)',
      summary:
        'Confirms Mayor Leni Robredo’s 91.65% election as Naga City’s first female mayor alongside her UP Diliman, UNC, and San Beda degrees.',
    },
  ];

  const submissions: VerificationSubmission[] = [
    {
      id: 'sub-201',
      candidateId: 'cand-chel-diokno',
      candidateName: 'Rep. Jose Manuel "Chel" Diokno',
      submissionType: 'Primary Source Citation',
      title: '20th Congress House Bill No. 1625 Full Text & Committee Referral Record',
      documentType: 'House Record',
      publisher: 'House of Representatives Legislative Information System',
      sourceUrl: 'https://en.wikipedia.org/wiki/Chel_Diokno',
      evidenceSummary:
        'Cross-checks House Bill No. 1625 (West Philippine Sea Mandatory Education Act of 2025) committee referral dates against Wikipedia 20th Congress citations.',
      submittedByUserId: 'seed-gatherer-1',
      submittedByName: 'C. Villanueva (Verified Gatherer)',
      submittedAt: hoursAgo(14),
      verificationEndsAt: hoursFromNow(34),
      status: 'pending_verification',
      peerAttestations: 4,
      peerFlags: 0,
      attestedByUserIds: [],
      flaggedByUserIds: [],
    },
    {
      id: 'sub-202',
      candidateId: 'cand-bam-aquino',
      candidateName: 'Sen. Paolo Benigno "Bam" Aquino IV',
      submissionType: 'Regional Polling Dataset',
      title: 'Southern Luzon & Bicol Higher-Education Support Tracking (n=1,200)',
      documentType: 'Field Survey',
      publisher: 'Philippine Election Tracking & Wikipedia Polling Archive',
      sourceUrl: 'https://en.wikipedia.org/wiki/Opinion_polling_for_the_2025_Philippine_Senate_election',
      evidenceSummary:
        'Audited regional breakdown for Sen. Bam Aquino’s tertiary education and MSME agenda across Calabarzon and Bicol provinces.',
      proposedRegion: 'Southern Luzon & Bicol',
      proposedSupportPct: 72,
      proposedUndecidedPct: 16,
      proposedOpposedPct: 12,
      proposedSampleSize: 1200,
      submittedByUserId: 'seed-gatherer-2',
      submittedByName: 'M. Bautista (Verified Gatherer)',
      submittedAt: hoursAgo(22),
      verificationEndsAt: hoursFromNow(26),
      status: 'pending_verification',
      peerAttestations: 3,
      peerFlags: 0,
      attestedByUserIds: [],
      flaggedByUserIds: [],
    },
    {
      id: 'sub-203',
      candidateId: 'cand-rufus-rodriguez',
      candidateName: 'Rep. Rufus Bautista Rodriguez',
      submissionType: 'Dossier Amendment',
      title: 'Cagayan de Oro 2nd District 2025 Final COMELEC Statement of Votes Abstract',
      documentType: 'COMELEC Filing',
      publisher: 'COMELEC & Wikipedia 2025 Philippine House Elections',
      sourceUrl: 'https://en.wikipedia.org/wiki/2025_Philippine_House_of_Representatives_elections',
      evidenceSummary:
        'Adds precinct-verified total valid votes (135,015) and 94.54% vote share confirmation for Rep. Rufus Rodriguez in the 20th Congress.',
      submittedByUserId: 'seed-gatherer-3',
      submittedByName: 'D. Magbanua (Verified Gatherer)',
      submittedAt: hoursAgo(9),
      verificationEndsAt: hoursFromNow(39),
      status: 'pending_verification',
      peerAttestations: 3,
      peerFlags: 0,
      attestedByUserIds: [],
      flaggedByUserIds: [],
    },
  ];

  const forums: ForumTopic[] = [
    {
      id: 'forum-1',
      title: 'Evaluating RA 10931 (Free College Tuition) & Tertiary Education Subsidies in the 20th Congress',
      category: 'Education & Labor',
      candidateId: 'cand-bam-aquino',
      candidateName: 'Sen. Paolo Benigno "Bam" Aquino IV',
      summary:
        'Discussing funding sustainability for State Universities and Colleges (SUCs) and TESDA vocational tracks under Sen. Bam Aquino’s tertiary education framework.',
      authorId: 'seed-user-1',
      authorDisplay: 'CivicObserver-NCR',
      authorRole: 'citizen',
      createdAt: hoursAgo(36),
      upvotes: 42,
      upvotedByUserIds: [],
      posts: [
        {
          id: 'post-101',
          authorId: 'seed-user-2',
          authorDisplay: 'M. Bautista',
          authorRole: 'gatherer',
          isPseudonymous: false,
          body: 'Expanding SUCs is critical, but provincial campuses also need living-allowance stipends (TES) so low-income students from rural barangays can cover transport and board.',
          createdAt: hoursAgo(28),
          upvotes: 21,
          upvotedByUserIds: [],
          reportCount: 0,
          reportedByUserIds: [],
        },
      ],
    },
    {
      id: 'forum-2',
      title: 'Malasakit Centers (RA 11463) vs. Direct PhilHealth Primary Care Benefits: Where should health budgets go?',
      category: 'Healthcare & Social Services',
      candidateId: 'cand-bong-go',
      candidateName: 'Sen. Christopher Lawrence "Bong" Go',
      summary:
        'Comparing one-stop hospital assistance centers championed by Sen. Bong Go with automatic zero-balance PhilHealth outpatient coverage.',
      authorId: 'seed-user-3',
      authorDisplay: 'MindanaoHealth-104',
      authorRole: 'citizen',
      createdAt: hoursAgo(24),
      upvotes: 35,
      upvotedByUserIds: [],
      posts: [
        {
          id: 'post-201',
          authorId: 'seed-user-4',
          authorDisplay: 'NurseClarisse-VII',
          authorRole: 'citizen',
          isPseudonymous: false,
          body: 'Malasakit Centers clearly cut down paperwork for indigent families at DOH hospitals, while stronger PhilHealth case rates reduce the need to seek guarantee letters in the first place.',
          createdAt: hoursAgo(16),
          upvotes: 18,
          upvotedByUserIds: [],
          reportCount: 0,
          reportedByUserIds: [],
        },
      ],
    },
    {
      id: 'forum-3',
      title: '20th Congress House Priorities: Campus Freedom Spaces, West Philippine Sea Education & Regional Universities',
      category: 'Governance & Accountability',
      candidateId: 'cand-chel-diokno',
      candidateName: 'Rep. Jose Manuel "Chel" Diokno',
      summary:
        'Reviewing House measures filed by party-list and district representatives such as Rep. Chel Diokno, Rep. Leila de Lima, and Rep. Rufus Rodriguez.',
      authorId: 'seed-user-5',
      authorDisplay: 'Voter-CDO-209',
      authorRole: 'citizen',
      createdAt: hoursAgo(19),
      upvotes: 29,
      upvotedByUserIds: [],
      posts: [
        {
          id: 'post-301',
          authorId: 'seed-user-6',
          authorDisplay: 'D. Magbanua',
          authorRole: 'gatherer',
          isPseudonymous: false,
          body: 'Interesting overlap between Rep. Diokno’s Students’ Rights bill and Rep. Rodriguez’s Higher Education Freedom Spaces measure—both emphasize protecting campus academic autonomy.',
          createdAt: hoursAgo(12),
          upvotes: 16,
          upvotedByUserIds: [],
          reportCount: 0,
          reportedByUserIds: [],
        },
      ],
    },
    {
      id: 'forum-4',
      title: 'Scaling City-Level Open Procurement & People’s Council Models from Pasig and Naga Nationwide',
      category: 'Governance & Accountability',
      candidateId: 'cand-vico-sotto',
      candidateName: 'Mayor Victor Ma. Regis "Vico" Sotto',
      summary:
        'Examining local governance transparency initiatives under Mayor Vico Sotto in Pasig and Mayor Leni Robredo’s participatory governance platform in Naga.',
      authorId: 'seed-user-7',
      authorDisplay: 'BicolCivic-88',
      authorRole: 'citizen',
      createdAt: hoursAgo(10),
      upvotes: 44,
      upvotedByUserIds: [],
      posts: [],
    },
  ];

  return {
    seedVersion: CURRENT_SEED_VERSION,
    reviewerClaimed: false,
    reviewerPasscodeHash: null,
    candidates,
    sources,
    submissions,
    forums,
    users: [],
    sessions: [],
    otpChallenges: [],
    pendingRegistrations: [],
    oauthStates: [],
    oauthExchangeCodes: [],
    webauthnChallenges: [],
    captchaChallenges: [],
  };
}

let cachedDb: CivicDatabase | null = null;

export function getDb(): CivicDatabase {
  if (cachedDb) return cachedDb;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (fs.existsSync(DB_PATH)) {
    try {
      const raw = fs.readFileSync(DB_PATH, 'utf8');
      const parsed = JSON.parse(raw) as CivicDatabase;
      if (parsed && Array.isArray(parsed.candidates)) {
        if ((parsed.seedVersion ?? 1) < CURRENT_SEED_VERSION) {
          const fresh = buildInitialSeed();
          cachedDb = {
            ...fresh,
            reviewerClaimed: parsed.reviewerClaimed,
            reviewerPasscodeHash: parsed.reviewerPasscodeHash,
            users: parsed.users || [],
            sessions: parsed.sessions || [],
            otpChallenges: parsed.otpChallenges || [],
            pendingRegistrations: parsed.pendingRegistrations || [],
            oauthStates: parsed.oauthStates || [],
            oauthExchangeCodes: parsed.oauthExchangeCodes || [],
            webauthnChallenges: parsed.webauthnChallenges || [],
            captchaChallenges: parsed.captchaChallenges || [],
          };
          saveDb();
          return cachedDb;
        }
        parsed.pendingRegistrations = parsed.pendingRegistrations || [];
        parsed.oauthStates = parsed.oauthStates || [];
        parsed.oauthExchangeCodes = parsed.oauthExchangeCodes || [];
        parsed.captchaChallenges = parsed.captchaChallenges || [];
        cachedDb = parsed;
        return cachedDb;
      }
    } catch {
      // Fall through to re-seed if file was corrupted
    }
  }
  cachedDb = buildInitialSeed();
  saveDb();
  return cachedDb;
}

export function saveDb(): void {
  if (!cachedDb) return;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = `${DB_PATH}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(cachedDb, null, 2), 'utf8');
  fs.renameSync(tmpPath, DB_PATH);
}

export function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(6).toString('hex')}`;
}
