import { useState, useEffect, useCallback, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Shield,
  Menu,
  X,
  User,
  Sun,
  Moon,
  WifiOff,
  PhoneCall,
  Mic,
  ChevronRight,
  LogOut,
  Home,
  BookOpen,
  MapPin,
  FileText,
  Users,
  Bot,
  Bookmark,
  UserCircle,
  Settings,
  AlertTriangle,
  Navigation,
  Droplets,
  KeyRound,
  Store,
  Trees,
  GitCompare,
  Calendar,
  HelpCircle,
  School,
  ReceiptText,
  Gift,
  Database,
  Building2,
  BusFront,
  Route,
  Lightbulb,
  Leaf,
  ShieldAlert,
  ShieldCheck,
  GitFork,
  Scale,
  Wheat,
  BarChart2,
  HeartHandshake,
  Volume2,
  Recycle,
  HeartPulse,
  Zap,
  GraduationCap,
  FolderLock,
  ClipboardList,
  FileSearch,
  Captions,
  Compass,
  Landmark,
  Radio,
  Languages,
  MonitorCheck,
  EyeOff,
  Globe2,
  Accessibility,
} from 'lucide-react';

import { useAuth } from '../context/AuthContext';
import { can } from '../services/accessControl';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { useNetwork } from '../context/NetworkContext';
import { logDiagnostic } from '../utils/diagnostics';
import './Navbar.responsive.css';

import LanguageSwitcher from './LanguageSwitcher';
import NavCurrentState from './navigation/NavCurrentState';
import PlainLanguageToggle from './common/PlainLanguageToggle';
import FocusModeNavToggle from './common/FocusModeNavToggle';
import OfflineCacheStatusModal from './common/OfflineCacheStatusModal';
import EmergencyHelplineModal from './emergency/EmergencyHelplineModal';
import VoiceSearchInput from './common/VoiceSearchInput';
import MultilingualVoiceNavigationModal from './navigation/MultilingualVoiceNavigationModal';
import MobileDrawerCloseControl from './navigation/MobileDrawerCloseControl';

const PATH_ALIASES = {
  '/services': ['/services'],
  '/nearby': ['/nearby', '/nearby-offices'],
  '/cooperative-housing': [
    '/cooperative-housing',
    '/cooperative-housing-records',
    '/registrar-complaint-prep',
  ],
  '/irrigation-canal': [
    '/irrigation-canal',
    '/canal-rotation-schedule',
    '/tail-end-water-grievance',
  ],
  '/product-safety-workspace': [
    '/product-safety-workspace',
    '/product-safety-routing',
    '/consumer-product-incident-prep',
  ],
  '/cemetery-navigator': [
    '/cemetery-navigator',
    '/cemetery-land-records',
    '/cemetery-grievance-guide',
  ],
  '/waterbody-safety-directory': [
    '/waterbody-safety-directory',
    '/waterbody-recreation-notices',
    '/waterbody-access-restrictions',
  ],
  '/mediation-directory': [
    '/mediation-directory',
    '/mediation-suitability',
    '/community-mediation-directory',
  ],
  '/data-quality-lineage': [
    '/data-quality-lineage',
    '/dataset-quality-portal',
    '/dataset-version-lineage',
  ],
  '/crematorium-environmental-compliance': [
    '/crematorium-environmental-compliance',
    '/burial-ground-environmental-compliance',
    '/cremation-environmental-hub',
  ],
  '/utility-meter-evidence': [
    '/utility-meter-evidence',
    '/meter-bill-correction',
    '/estimated-bill-evidence',
  ],
  '/office-token-monitor': [
    '/office-token-monitor',
    '/counter-disruption-monitor',
    '/services/office-token-monitor',
  ],
  '/early-intervention-directory': [
    '/early-intervention-directory',
    '/services/early-intervention-directory',
  ],
  '/ddrs-directory': ['/ddrs-directory', '/services/ddrs-directory'],
  '/public-health-insurance-guide': [
    '/public-health-insurance-guide',
    '/services/public-health-insurance-guide',
  ],
  '/clinical-establishment-explorer': [
    '/clinical-establishment-explorer',
    '/facility-disclosure-explorer',
    '/services/clinical-establishment-explorer',
  ],
  '/apprenticeship-compliance-explorer': [
    '/apprenticeship-compliance-explorer',
    '/apprenticeship-evidence-explorer',
    '/services/apprenticeship-compliance-explorer',
  ],
  '/public-childcare-explorer': [
    '/public-childcare-explorer',
    '/childcare-facility-explorer',
    '/services/public-childcare-explorer',
  ],
  '/patient-rights-workflow': [
    '/patient-rights-workflow',
    '/medical-record-access-workflow',
    '/services/patient-rights-workflow',
  ],
  '/medicine-price-control': [
    '/medicine-price-control',
    '/essential-drug-price-comparison',
    '/services/medicine-price-control',
  ],
  '/product-recalls': ['/product-recalls', '/services/product-recalls'],
  '/weighbridge-calibration-guide': [
    '/weighbridge-calibration-guide',
    '/public-weighbridge-calibration',
    '/weighbridge-complaint-guide',
  ],
  '/market-auction-transparency': [
    '/market-auction-transparency',
    '/mandi-auction-transparency',
    '/trader-licence-transparency',
  ],
  '/agricultural-procurement-dispute': [
    '/agricultural-procurement-dispute',
    '/procurement-weighment-dispute',
    '/farmer-payment-deduction-dispute',
  ],
  '/university-grievance-ombudsperson': [
    '/university-grievance-ombudsperson',
    '/student-grievance-tracker',
    '/services/university-grievance-ombudsperson',
  ],
  '/tenders': ['/tenders', '/tender-readiness'],
  '/bus-pass-navigator': [
    '/bus-pass-navigator',
    '/bus-pass-eligibility-renewal',
    '/bus-concession-dispute',
  ],
  '/community-facilities': ['/community-facilities', '/facility-directory'],
  '/community-hall-dispute-assistant': [
    '/community-hall-dispute-assistant',
    '/community-hall-booking-rules',
    '/hall-fee-cancellation-dispute',
  ],
  '/rental-checklist': ['/rental-checklist', '/rental-transition', '/rental-records'],
  '/address-change-planner': [
    '/address-change-planner',
    '/address-change',
    '/move-planner',
  ],
  '/community-energy-simulator': [
    '/community-energy-simulator',
    '/energy-transition-simulator',
    '/local-power-mix',
  ],
  '/misinformation-triage-arena': [
    '/misinformation-triage-arena',
    '/civic-misinformation-triage',
    '/verify-before-you-share',
  ],
  '/water-commons-simulator': [
    '/water-commons-simulator',
    '/water-commons',
    '/watershed-simulation',
  ],
  '/groundwater-compliance': ['/groundwater-compliance', '/borewell-compliance'],
  '/cyber-safety-escape-room': [
    '/cyber-safety-escape-room',
    '/defend-service-account',
    '/cyber-escape-room',
  ],
  '/public-data-viz-challenge': [
    '/public-data-viz-challenge',
    '/data-visualisation-challenge',
    '/data-viz-challenge',
  ],
  '/accessibility-caption-quest': [
    '/accessibility-caption-quest',
    '/notice-accessibility-quest',
    '/caption-quest',
  ],
  '/accessibility-route-builder': [
    '/accessibility-route-builder',
    '/accessibility-route-challenge',
    '/repair-public-journey',
  ],
  '/safe-migration-game': [
    '/safe-migration-game',
    '/safe-migration-planner',
    '/migration-safety-game',
  ],
  '/rti-request-design-studio': [
    '/rti-request-design-studio',
    '/rti-design-studio',
    '/rti-studio',
  ],
  '/counter-demand': [
    '/counter-demand',
    '/counter-demand-forecasting',
    '/queue-staffing',
  ],
  '/site-diary-investigator': [
    '/site-diary-investigator',
    '/public-works-investigator',
    '/site-diary-game',
  ],
  '/federated-data': ['/federated-data', '/federated-civic-data'],
  '/up-jan-sunwai': [
    '/up-jan-sunwai',
    '/jan-sunwai',
    '/jan-sunwai-workspace',
    '/public-hearings',
  ],
  '/public-hearing-roleplay-studio': [
    '/public-hearing-roleplay-studio',
    '/public-hearing-studio',
    '/community-decision-roleplay',
  ],
  '/water-standpost-repair': ['/water-standpost-repair', '/standpost-repair'],
  '/municipal-contract-monitor': [
    '/municipal-contract-monitor',
    '/contract-monitor',
    '/contract-anomaly-simulator',
  ],
  '/synthetic-datasets': ['/synthetic-datasets', '/dataset-generator'],
  '/disability-benefit-simulator': [
    '/disability-benefit-simulator',
    '/disability-journey-simulator',
  ],
  '/disability-tax-deduction': [
    '/disability-tax-deduction',
    '/services/disability-tax-deduction',
  ],
  '/gharaunda-guide': ['/gharaunda-guide', '/services/gharaunda-guide'],
  '/legal-guardianship-planner': [
    '/legal-guardianship-planner',
    '/services/legal-guardianship-planner',
  ],
  '/outbreak-info-simulator': [
    '/outbreak-info-simulator',
    '/public-health-outbreak-simulator',
    '/signal-vs-rumour',
  ],
  '/forest-commons-game': [
    '/forest-commons-game',
    '/forest-commons-stewardship',
    '/forest-rights-map-game',
  ],
  '/transit-rescue-game': [
    '/transit-rescue-game',
    '/public-transit-rescue',
    '/last-mile-journey-puzzle',
  ],
  '/civic-language-decoder': [
    '/civic-language-decoder',
    '/language-decoder',
    '/notice-decoder',
  ],
};

const PREFIX_TARGETS = new Set([
  '/continuity-planner',
  '/ward-budget',
  '/water-quality',
  '/open-contracting',
  '/road-safety',
  '/flood-board',
  '/school-zone-safety',
  '/pedestrian-barrier-map',
  '/provenance',
  '/admin',
  '/learn/facility-maintenance-priority',
  '/learn/civic-rights-escape-room',
  '/learn/impact-evaluation-lab',
  '/learn/discharge-continuity-simulator',
  '/learn/heat-equity-detective',
  '/learn/climate-adaptation-town-planner',
  '/learn/ward-boundary-simulator',
  '/learn/scheme-change-impact-simulator',
  '/learn/volunteer-dispatch',
  '/learn/bias-investigation',
  '/learn/notice-deadline-planner',
  '/learn/forensics-lab',
  '/learn/emergency-communication-relay',
  '/learn/community-budget-assembly',
  '/learn/neighbourhood-noise-evidence-lab',
  '/learn/transit-disruption-game',
  '/learn/supply-chain-resilience-game',
  '/learn/community-mediation-arena',
  '/learn/pollution-evidence-quest',
  '/learn/kiosk-usability',
  '/learn/data-interoperability-quest',
  '/learn/civic-evidence-redaction-puzzle',
]);

const EXPLORE_LINKS = [
  { to: '/services', labelKey: 'nav.services', fallback: 'Services', icon: BookOpen },
  { to: '/guides/student-deposit-refund', label: 'Student Deposit Refund Tracker', icon: ReceiptText },
  { to: '/guides/student-state-transport-concession', label: 'Student Transport Concession', icon: Route },
  { to: '/guides/student-fee-concession-renewal', label: 'Fee Concession Renewal', icon: GraduationCap },
  { to: '/guides/student-campus-bicycle-mobility', label: 'Campus Bicycle & Shared Mobility', icon: GraduationCap },
  { to: '/guides/student-exam-revaluation', label: 'Exam Revaluation Guide', icon: GraduationCap },
  { to: '/guides/death-registration-correction', label: 'Death Registration Guide', icon: FileText },
  { to: '/guides/education-loan-interest-subsidy', label: 'Education Loan Subsidy Checker', icon: GraduationCap },
  { to: '/guides/senior-citizen-maintenance-tribunal', label: 'Senior Citizen Tribunal Guide', icon: Scale },
  { to: '/utility-bill-correction', activeTarget: '/utility-bill-correction', label: 'Utility Bill Correction', icon: ReceiptText },
  { to: '/disability-pension-verification', activeTarget: '/disability-pension-verification', label: 'Disability Pension Verification', icon: HeartPulse },
  { to: '/student-document-attestation', activeTarget: '/student-document-attestation', label: 'Student Document Attestation', icon: Globe2 },
  { to: '/senior-citizen-home-visits', activeTarget: '/senior-citizen-home-visits', label: 'Senior Citizen Home Visits', icon: Home },
  { to: '/accessible-building-report', activeTarget: '/accessible-building-report', label: 'Accessible Building Reports', icon: Building2 },
  { to: '/crop-insurance-claim', activeTarget: '/crop-insurance-claim', label: 'Crop Insurance Claims', icon: ShieldCheck },
  { to: '/soil-health-card-correction', activeTarget: '/soil-health-card-correction', label: 'Soil Health Card Support', icon: Leaf },
  { to: '/ration-household-update', activeTarget: '/ration-household-update', label: 'Ration Card Household Updates', icon: Store },
  { to: '/guides/marriage-registration-correction', label: 'Marriage Registration Guide', icon: FileText },
  { to: '/guides/senior-citizen-card-directory', label: 'Senior Citizen Card Directory', icon: Users },
  { to: '/guides/student-exam-fee-refund', label: 'Exam Fee Refund Guide', icon: ReceiptText },
  { to: '/internship-stipend-followup', label: 'Internship Stipend Follow-up', icon: GraduationCap },
  { to: '/guides/inter-state-address-change', label: 'Inter-State Address Change Checklist', icon: MapPin },
  { to: '/caregiver-benefits', labelKey: 'nav.caregiverBenefits', fallback: 'Caregiver Benefit Directory', icon: HeartHandshake },
  { to: '/samarth-navigator', labelKey: 'nav.samarthNavigator', fallback: 'Samarth Respite-Care Navigator', icon: Home },
  { to: '/one-nation-one-ration-card-portability', label: 'One Nation One Ration Card Portability', icon: BookOpen },
  { to: '/gharaunda-guide', labelKey: 'nav.gharaundaGuide', fallback: 'Gharaunda Adult Group-Home Guide', icon: Building2 },
  { to: '/legal-guardianship-planner', labelKey: 'nav.legalGuardianshipPlanner', fallback: 'Legal Guardianship LLC Planner', icon: Scale },
  { to: '/scholarship-reconciliation', labelKey: 'nav.scholarshipReconciliation', fallback: 'Scholarship Reconciliation', icon: GraduationCap },
  { to: '/benefit-payment-reversal', labelKey: 'nav.benefitPaymentReversal', fallback: 'Benefit Payment Reversal', icon: ReceiptText },
  { to: '/offline-emergency-card', labelKey: 'nav.offlineEmergencyCard', fallback: 'Offline Emergency Card', icon: ShieldCheck },
  { to: '/government-office-holiday-closure-guide', label: 'Government Office Public Holiday and Citizen Service Closure Notice', icon: Calendar },
  { to: '/acronyms', label: 'Acronyms', icon: FileText },
  { to: '/eligibility', label: 'Eligibility Checker', icon: Shield },
  { to: '/nearby', labelKey: 'nav.nearby', fallback: 'Nearby Centers', icon: MapPin },
  { to: '/birth-record-parent-detail-correction', label: 'Birth Record Parent Detail Correction', icon: BookOpen },
  { to: '/office-token-monitor', labelKey: 'nav.officeTokenMonitor', fallback: 'Office Token & Disruption Monitor', icon: MonitorCheck },
  { to: '/crematorium-directory', label: 'Crematorium Directory', icon: Users },
  { to: '/public-cemetery-burial-record-maintenance-guide', label: 'Public Cemetery Burial Records & Maintenance', icon: FileText },
  { to: '/cemetery-navigator', labelKey: 'nav.cemeteryNavigator', fallback: 'Cemetery Land Record & Grievance', icon: Landmark },
  { to: '/cremation-booking-fee-audit', label: 'Cremation Fee & Receipt Audit', icon: ReceiptText },
  { to: '/crematorium-environmental-compliance', labelKey: 'nav.crematoriumEnvironmentalHub', fallback: 'Crematorium Environmental Information', icon: ShieldCheck },
  { to: '/weighbridge-calibration-guide', labelKey: 'nav.weighbridgeCalibration', fallback: 'Weighbridge & Market Measurement', icon: Scale },
  { to: '/market-auction-transparency', labelKey: 'nav.marketAuctionTransparency', fallback: 'Market Auction & Trader Licence', icon: Store },
  { to: '/agricultural-procurement-dispute', labelKey: 'nav.agriculturalProcurementDispute', fallback: 'Agricultural Procurement Dispute Builder', icon: Wheat },
  { to: '/water-tanker', label: 'Water Tanker Tracker', icon: Droplets },
  { to: '/cooperative-housing', labelKey: 'nav.cooperativeHousing', fallback: 'Cooperative Housing & Registrar', icon: Building2 },
  { to: '/mediation-directory', labelKey: 'nav.mediationDirectory', fallback: 'Mediation Directory & Suitability Triage', icon: Scale },
  { to: '/data-quality-lineage', labelKey: 'nav.dataQualityPortal', fallback: 'Public Data Quality & Lineage', icon: Database },
  { to: '/product-safety-workspace', labelKey: 'nav.productSafety', fallback: 'Product Safety & Regulator Routing', icon: ShieldAlert },
  { to: '/waterbody-safety-directory', labelKey: 'nav.waterbodySafetyDirectory', fallback: 'Waterbody Safety & Access Notices', icon: Droplets },
  { to: '/utility-meter-evidence', labelKey: 'nav.utilityMeterEvidence', fallback: 'Meter & Estimated Bill Evidence', icon: ReceiptText },
  { to: '/up-heatwave-relief', labelKey: 'nav.heatwaveRelief', fallback: 'UP Heatwave & Cooling Map', icon: Sun },
  { to: '/heatwave-action-dashboard', labelKey: 'nav.heatwaveActionDashboard', fallback: 'Heatwave Action Dashboard', icon: Sun },
  { to: '/school-transfer-certificate-follow-up', label: 'School Transfer Certificate Follow Up', icon: BookOpen },
  { to: '/learn/heat-equity-detective', labelKey: 'nav.heatEquityDetective', fallback: 'Heat Equity Detective', icon: Trees },
  { to: '/water-quality', label: 'Water Quality Register', icon: Droplets },
  { to: '/public-water-sample-collection-request-guide', label: 'Public Drinking Water Supply Complaint Sample Collection Request', icon: Droplets },
  { to: '/water-standpost-repair', label: 'Water Standpost Repair', icon: Droplets },
  { to: '/water-commons-simulator', labelKey: 'nav.waterCommonsSimulator', fallback: 'Local Water Commons Simulation', icon: Droplets },
  { to: '/groundwater-compliance', label: 'Groundwater & Borewell Compliance', icon: Droplets },
  { to: '/pds-shops', label: 'Fair Price Shops (PDS)', icon: Store },
  { to: '/school-disability-accommodation-planner', label: 'School Disability Accommodation Planner', icon: BookOpen },
  { to: '/community-facilities', label: 'Community Facilities', icon: Home },
  { to: '/gram-sabha-notice-resolution-records-guide', label: 'Gram Sabha Meeting Notice and Resolution Record Access', icon: Landmark },
  { to: '/community-hall-dispute-assistant', labelKey: 'nav.communityHallDispute', fallback: 'Community Hall Fee & Dispute Assistant', icon: Landmark },
  { to: '/neighbourhood-resource-exchange', labelKey: 'nav.neighbourhoodResource', fallback: 'Neighbourhood Resource Exchange', icon: Gift },
  { to: '/public-toilets', label: 'Public Toilets', icon: MapPin },
  { to: '/public-toilet-audit-network', labelKey: 'nav.toiletAuditNetwork', fallback: 'Toilet Audit Network', icon: ShieldCheck },
  { to: '/library-directory', label: 'Public Libraries', icon: BookOpen },
  { to: '/early-intervention-directory', labelKey: 'nav.earlyInterventionDirectory', fallback: 'Early Intervention & Support', icon: HeartPulse },
  { to: '/ddrs-directory', labelKey: 'nav.ddrsDirectory', fallback: 'DDRS Service Provider Directory', icon: HeartHandshake },
  { to: '/product-recalls', labelKey: 'nav.productRecalls', fallback: 'Product Recalls & Alerts', icon: ShieldAlert },
  { to: '/scholarship-payment-troubleshooter', label: 'Scholarship Payment Troubleshooter', icon: BookOpen },
  { to: '/scholarship-bank-seeding-status-enquiry-guide', label: 'Public School Scholarship Disbursement Bank Seeding Status Enquiry', icon: BookOpen },
  { to: '/inclusive-education-locator', label: 'Inclusive Education Locator', icon: GraduationCap },
  { to: '/unclaimed-property-guide', label: 'Unclaimed Property Guide', icon: Landmark },
  { to: '/fare-revision-explainer', labelKey: 'nav.fareRevisionExplainer', fallback: 'Transit Fare Revision Explainer', icon: MapPin },
  { to: '/bus-route-diversion-verification-guide', label: 'Public Bus Route Diversion Notice Verification and Passenger Enquiry', icon: Route },
  { to: '/bus-pass-navigator', labelKey: 'nav.busPassNavigator', fallback: 'Bus Pass & Concession Navigator', icon: BusFront },
  { to: '/bus-depot-lost-property-claim-guide', label: 'Public Bus Depot Lost Property Claim and Follow-up', icon: BusFront },
  { to: '/school-transfer-guide', label: 'School Transfer & Equivalence', icon: GraduationCap },
  { to: '/exam-accommodation-planner', label: 'Exam Accommodation Planner', icon: FileText },
  { to: '/women-disability-support', labelKey: 'nav.womenDisabilitySupport', fallback: 'Women & Disability Support', icon: HeartHandshake },
  { to: '/college-migration-eligibility-guide', label: 'College Migration Eligibility Guide', icon: BookOpen },
  { to: '/skill-training-assessment-result-recheck-guide', label: 'Government Skill Training Assessment Recheck and Result Correction', icon: GraduationCap },
  { to: '/niramaya-guide', labelKey: 'nav.niramayaGuide', fallback: 'Niramaya Health Insurance', icon: HeartPulse },
  { to: '/public-health-insurance-guide', labelKey: 'nav.publicHealthEntitlementGuide', fallback: 'Disability Public Health Coverage', icon: HeartPulse },
  { to: '/disability-tax-deduction', labelKey: 'nav.disabilityTaxDeduction', fallback: 'Disability Tax Deductions', icon: ReceiptText },
  { to: '/pwd-disaster-support', labelKey: 'nav.pwdDisasterSupport', fallback: 'PwD Disaster & Device Support', icon: ShieldAlert },
  { to: '/tenders', labelKey: 'nav.tenders', fallback: 'Tender Readiness', icon: FileText },
  { to: '/public-works-tracker', labelKey: 'nav.publicWorksTracker', fallback: 'Public Works Milestones', icon: ClipboardList },
  { to: '/public-exam-access-support-request', label: 'Public Exam Access Support Request', icon: BookOpen },
  { to: '/trade-licence-noc-planner', label: 'Trade Licence & NOC Planner', icon: Store },
  { to: '/fee-evidence', label: 'Fee Evidence Assistant', icon: ReceiptText },
  { to: '/parking-fee-dispute', labelKey: 'nav.parkingFeeDispute', fallback: 'Parking Fee & Receipt Check', icon: ReceiptText },
  { to: '/rental-checklist', label: 'Rental Checklist', icon: KeyRound },
  { to: '/address-change-planner', labelKey: 'nav.addressChange', fallback: 'Address Change Planner', icon: Navigation },
  { to: '/safe-migration-game', labelKey: 'nav.safeMigrationGame', fallback: 'Safe Migration Planning Game', icon: Compass },
  { to: '/form-field-explainer', labelKey: 'nav.formExplainer', fallback: 'Form Field Explainer', icon: HelpCircle },
  { to: '/apprenticeship-profile-correction', label: 'Apprenticeship Profile Correction', icon: BookOpen },
  { to: '/government-iti-trade-change-institute-transfer-guide', label: 'Government ITI Trade Change and Institute Transfer Procedure', icon: School },
  { to: '/citizen-drafts', label: 'Citizen Drafts & Sync', icon: FileText },
  { to: '/provenance', label: 'Data Lineage', icon: GitFork },
  { to: '/learn/civic-rights-escape-room', labelKey: 'nav.civicRightsEscapeRoom', fallback: 'Civic Rights Escape Room', icon: KeyRound },
  { to: '/cyber-safety-escape-room', labelKey: 'nav.cyberSafetyEscapeRoom', fallback: 'Cyber-Safety Escape Room', icon: ShieldAlert },
  { to: '/learn/impact-evaluation-lab', labelKey: 'nav.impactEvaluationLab', fallback: 'Impact Evaluation Lab', icon: Scale },
  { to: '/learn/forensics-lab', labelKey: 'nav.forensicsLab', fallback: 'Civic Data Forensics Lab', icon: Scale },
  { to: '/employment-exchange-registration-renewal', activeTarget: '/employment-exchange-registration-renewal', label: 'Employment Exchange Registration Renewal', icon: BookOpen },
  { to: '/learn/civic-evidence-redaction-puzzle', labelKey: 'nav.evidenceRedactionPuzzle', fallback: 'Evidence Redaction Puzzle', icon: EyeOff },
  { to: '/counter-demand', labelKey: 'nav.counterDemand', fallback: 'Counter Demand & Staffing', icon: BarChart2 },
  { to: '/learn/bias-investigation', labelKey: 'nav.biasInvestigation', fallback: 'Data Bias Investigation', icon: Database },
  { to: '/surveys', label: 'Civic Surveys', icon: FileText },
  { to: '/learn/translation-quality-tournament', labelKey: 'nav.translationTournament', fallback: 'Translation Tournament', icon: Languages },
  { to: '/learn/public-asset-mystery', labelKey: 'nav.publicAssetMystery', fallback: 'Public Asset Mystery', icon: Landmark },
  { to: '/workplace-creche-access-complaints', label: 'Workplace Creche Access Complaints', icon: BookOpen },
  { to: '/learn/pollution-evidence-quest', labelKey: 'nav.pollutionEvidenceQuest', fallback: 'Pollution Evidence Quest', icon: Leaf },
  { to: '/learn/data-interoperability-quest', labelKey: 'nav.dataInteroperabilityQuest', fallback: 'Data Interoperability Quest', icon: GitCompare },
  { to: '/learn/kiosk-usability', labelKey: 'nav.kioskUsability', fallback: 'Kiosk Usability Lab', icon: MonitorCheck },
  { to: '/evidence-bundles', label: 'Evidence Bundles', icon: FolderLock },
  { to: '/data-clean-room', label: 'Data Clean Room', icon: Shield },
  { to: '/up-jan-sunwai', labelKey: 'nav.upJanSunwai', fallback: 'UP Jan Sunwai & Hearings', icon: Calendar },
  { to: '/maternity-benefit-readiness-planner', label: 'Maternity Benefit Readiness Planner', icon: BookOpen },
  { to: '/environmental-consultation-builder', labelKey: 'nav.environmentalConsultationBuilder', fallback: 'EIA Consultation Builder', icon: Leaf },
  { to: '/continuity-planner', labelKey: 'nav.continuityPlanner', fallback: 'Continuity & Drills', icon: ShieldAlert },
  { to: '/senior-citizen-tribunal', label: 'Senior Citizen Tribunal', icon: Scale },
  { to: '/rera-dispute-workspace', label: 'RERA Homebuyer Rights', icon: Building2 },
  { to: '/stray-animal-workspace', label: 'Stray Animal & Rabies PEP', icon: HeartHandshake },
  { to: '/animal-carcass-removal', label: 'Carcass Removal & Receipt', icon: ShieldAlert },
  { to: '/public-veterinary-hospital-vaccination-camp-guide', label: 'Public Veterinary Hospital Service and Livestock Vaccination Camp Enquiry', icon: HeartPulse },
  { to: '/unorganised-worker-profile-update', label: 'Unorganised Worker Profile Update', icon: BookOpen },
  { to: '/unorganised-worker-welfare', labelKey: 'workerWelfareJourney.navLabel', fallback: 'Worker Welfare Pathway Guide', icon: BookOpen },
  { to: '/noise-pollution-workspace', label: 'Noise Pollution & Curfew', icon: Volume2 },
  { to: '/solid-waste-workspace', label: 'Solid Waste & NGT', icon: Recycle },
  { to: '/msw-route-reconciliation', label: 'MSW Collection Route Reconciliation & Missed-Pickup', icon: Recycle },
  { to: '/route-planning', label: 'Route Planning & Audit', icon: Route },
  { to: '/bus-contract-performance', labelKey: 'nav.busContractPortal', fallback: 'Bus Contract & Missed Trips', icon: Route },
  { to: '/clinical-establishment-workspace', label: 'Clinical Establishment & Patient Rights', icon: HeartPulse },
  { to: '/clinical-establishment-explorer', label: 'Clinical Establishment & Facility Explorer', icon: HeartPulse },
  { to: '/apprenticeship-compliance-explorer', label: 'Apprenticeship Compliance & Training Quality Explorer', icon: School },
  { to: '/public-childcare-explorer', activeTarget: '/public-childcare-explorer', label: 'Public Childcare & Inspection Explorer', icon: HeartHandshake },
  { to: '/patient-rights-workflow', label: 'Patient Rights & Medical Record Access', icon: HeartPulse },
  { to: '/medicine-price-control', label: 'Medicine Price-Control & Essential Drugs', icon: HeartPulse },
  { to: '/construction-worker-benefit-tracker', label: 'Construction Worker Benefit Tracker', icon: BookOpen },
  { to: '/learn/discharge-continuity-simulator', labelKey: 'nav.dischargeContinuitySimulator', fallback: 'Discharge Continuity Simulator', icon: HeartPulse },
  { to: '/outbreak-info-simulator', labelKey: 'nav.outbreakSimulator', fallback: 'Outbreak Info Simulator', icon: Radio },
  { to: '/electricity-consumer-workspace', label: 'Electricity & Consumer Rights', icon: Zap },
  { to: '/community-energy-simulator', labelKey: 'nav.energySimulator', fallback: 'Community Energy Simulator', icon: Sun },
  { to: '/misinformation-triage-arena', labelKey: 'nav.misinformationTriage', fallback: 'Misinformation Triage Arena', icon: ShieldCheck },
  { to: '/forest-commons-game', labelKey: 'nav.forestCommonsGame', fallback: 'Forest Commons Game', icon: Trees },
  { to: '/public-hospital-medical-record-copy-request', label: 'Public Hospital Medical Record Copy Request', icon: BookOpen },
  { to: '/transit-rescue-game', labelKey: 'nav.transitRescueGame', fallback: 'Transit Network Rescue', icon: Route },
  { to: '/civic-language-decoder', labelKey: 'nav.civicLanguageDecoder', fallback: 'Civic Language Decoder', icon: Languages },
  { to: '/accessibility-audit-workspace', label: 'Universal Accessibility Audit', icon: Scale },
  { to: '/accessibility-tracker', label: 'Accessibility Complaint Tracker', icon: Scale },
  { to: '/disability-grievance-navigator', labelKey: 'nav.disabilityGrievanceNavigator', fallback: 'Disability Grievance & Commissioner Navigator', icon: Scale },
  { to: '/accessibility-caption-quest', labelKey: 'nav.captionQuest', fallback: 'Accessibility Caption Quest', icon: Captions },
  { to: '/public-hospital-referral-follow-up', label: 'Public Hospital Referral Follow Up', icon: BookOpen },
  { to: '/accessibility-route-builder', labelKey: 'nav.accessibilityRouteBuilder', fallback: 'Accessibility Route Builder', icon: Route },
  { to: '/disability-benefit-simulator', labelKey: 'nav.disabilitySimulator', fallback: 'Disability Benefit Simulator', icon: HeartHandshake },
  { to: '/dark-patterns-workspace', label: 'Dark Patterns & Consumer Redressal', icon: Scale },
  { to: '/street-vendor-workspace', label: 'Street Vendor Rights & TVC', icon: Store },
  { to: '/municipal-hawker-stall-allocation-notice-guide', label: 'Municipal Hawker Market Stall Allocation Notice Verification', icon: Store },
  { to: '/rte-quota-workspace', label: 'RTE Quota & Child Rights', icon: GraduationCap },
  { to: '/evidence-dossier', label: 'Evidence Dossier & Integrity', icon: FolderLock },
  { to: '/public-ambulance-service-feedback', label: 'Public Ambulance Service Feedback', icon: BookOpen },
  { to: '/legal-sources', label: 'Legal Source Review', icon: Scale },
  { to: '/public-data-viz-challenge', labelKey: 'nav.dataVizChallenge', fallback: 'Data Visualisation Challenge', icon: BarChart2 },
  { to: '/rti-request-design-studio', labelKey: 'nav.rtiDesignStudio', fallback: 'RTI Request Design Studio', icon: FileSearch },
  { to: '/tenants', label: 'Authority Workspaces', icon: Building2 },
  { to: '/synthetic-datasets', label: 'Synthetic Dataset Generator', icon: Database },
  { to: '/civic-data-api', label: 'Civic Data API', icon: KeyRound },
  { to: '/vaccination-record-correction', label: 'Vaccination Record Correction', icon: BookOpen },
  { to: '/track', labelKey: 'nav.track', fallback: 'Track Status', icon: Settings },
  { to: '/civic-works', labelKey: 'nav.civicWorks', fallback: 'Ward Public Works', icon: Users },
  { to: '/micro-volunteer-board', activeTarget: '/micro-volunteer', labelKey: 'nav.microVolunteer', fallback: 'Micro-Volunteer Board', icon: ClipboardList },
  { to: '/public-projects', label: 'Public Project Timeline', icon: Building2 },
  { to: '/site-diary-investigator', labelKey: 'nav.siteDiaryInvestigator', fallback: 'Site Diary Investigator', icon: ClipboardList },
  { to: '/volunteer', labelKey: 'nav.volunteer', fallback: 'Volunteer Coordination', icon: KeyRound },
  { to: '/new-water-connection-application', label: 'New Water Connection Application', icon: BookOpen },
  { to: '/ward-budget', labelKey: 'nav.wardBudget', fallback: 'Ward Budget & Deliberation', icon: Users },
  { to: '/public-hearing-roleplay-studio', labelKey: 'nav.publicHearingRoleplayStudio', fallback: 'Public Hearing Roleplay Studio', icon: Scale },
  { to: '/federated-data', labelKey: 'nav.federatedData', fallback: 'Federated Civic Data', icon: Database },
  { to: '/open-contracting', labelKey: 'nav.openContracting', fallback: 'Procurement Red Flags', icon: ShieldAlert },
  { to: '/municipal-contract-monitor', labelKey: 'nav.municipalContractMonitor', fallback: 'Municipal Contract Monitor', icon: FileText },
  { to: '/road-safety', labelKey: 'nav.roadSafety', fallback: 'Road Safety Blackspots', icon: AlertTriangle },
  { to: '/water-interruption-tanker-request-directory', label: 'Water Interruption Tanker Request Directory', icon: BookOpen },
  { to: '/flood-board', labelKey: 'nav.floodBoard', fallback: 'UP Flood & Drain Response', icon: Droplets },
  { to: '/school-zone-safety', labelKey: 'nav.schoolZoneSafety', fallback: 'School Zone Safety', icon: School },
  { to: '/pedestrian-barrier-map', labelKey: 'nav.pedestrianBarriers', fallback: 'Pedestrian Barrier Map', icon: Navigation },
  { to: '/tree-health', labelKey: 'nav.treeHealth', fallback: 'Tree Health Inventory', icon: Trees },
  { to: '/learn/climate-adaptation-town-planner', labelKey: 'nav.climateTownPlanner', fallback: 'Climate Adaptation Town Planner', icon: Trees },
  { to: '/streetlights', labelKey: 'nav.streetlights', fallback: 'Streetlight Outages', icon: Lightbulb },
  { to: '/relief-operations', labelKey: 'nav.reliefOperations', fallback: 'Disaster Relief Operations', icon: HeartHandshake },
  { to: '/ghg-inventory', labelKey: 'nav.ghgInventory', fallback: 'GHG Inventory', icon: Leaf },
  { to: '/assistant', labelKey: 'nav.assistant', fallback: 'AI Assistant', icon: Bot },
  { to: '/translation-workspace', labelKey: 'nav.translationWorkspace', fallback: 'Translation Workspace', icon: KeyRound },
  { to: '/student-income-certificate-guide', label: 'Student Income Certificate Guide', icon: GraduationCap },
  { to: '/campus-road-safety', label: 'Student Road Safety and Traffic Hazard Reporting Near Institutions' },
  { to: '/first-time-voter-guide', label: 'Student Voter Registration and Electoral Literacy Guide for First-Time Voters' },
  { to: '/aadhaar-update', label: 'Student Aadhaar Update Appointment and Document Checklist' },
  { to: '/student-community-certificate-guide', label: 'Student Community Certificate Guide', icon: GraduationCap },
  { to: '/student-domicile-residence-guide', label: 'Student Domicile & Residence Guide', icon: GraduationCap },
  { to: '/student-transport-concession-assistant', label: 'Student Transport Concession Assistant', icon: GraduationCap },
  { to: '/campus-harassment-reporting-guide', label: 'Campus Harassment Reporting Guide', icon: ShieldAlert },
  { to: '/coaching-edtech-complaint-guide', label: 'Coaching and Ed-Tech Consumer Complaint Guide', icon: GraduationCap },
  { to: '/internship-offer-verification', label: 'Internship Offer Verification', icon: GraduationCap },
  { to: '/internship-stipend-navigator', label: 'Internship Stipend Delay Navigator', icon: GraduationCap },
  { to: '/internship-work-hours-safety', label: 'Internship Work-Hours, Leave and Safety Guide', icon: GraduationCap },
  { to: '/internship-certificate-resolution', label: 'Internship Certificate Resolution', icon: GraduationCap },
  { to: '/internship-agreement-bond', label: 'Internship Agreement and Unfair Bond Clause Explainer', icon: GraduationCap },
  { to: '/municipal-animal-birth-control-directory', label: 'Municipal Animal Birth Control Directory', icon: BookOpen },
  { to: '/public-playground-equipment-safety-report', label: 'Public Playground Equipment Safety Report', icon: BookOpen },
  { to: '/public-street-tree-hazard-reporting', label: 'Public Street Tree Hazard Reporting', icon: BookOpen },
  { to: '/hostel-deposit-mess-billing', label: 'Student Hostel Deposit Refund and Mess Billing Complaint Guide' },
  { to: '/bus-stop-accessibility', label: 'Student Bus Stop and Last-Mile Accessibility Reporting Tool' },
  { to: '/disability-udid-navigator', label: 'Student Disability Certificate and UDID Access Navigator' },
  { to: '/campus-harassment-options', label: 'Student Sexual Harassment at Higher-Education Institution Reporting Guide' },
  { to: '/anti-ragging-support', label: 'Student Anti-Ragging Complaint and Support Route Finder' },
  { to: '/university-grievance-ombudsperson', label: 'University Student Grievance & Ombudsperson Tracker', icon: GraduationCap },
  { to: '/abc-credit-transfer', label: 'Student Academic Bank of Credits (ABC) Account and Credit Transfer Guide' },
  { to: '/student-record-mismatch', label: 'Student Name and Date-of-Birth Record Mismatch Resolution Guide' },
  { to: '/internship-hours-safety', label: 'Internship Work-Hours, Leave and Safety Concern Guide' },
  { to: '/internship-stipend-delay', label: 'Internship Stipend Delay and Non-Payment Rights Navigator' },
  { to: '/internship-agreement-review', label: 'Internship Agreement and Unfair Bond Clause Explainer' },
  { to: '/mess-food-safety', label: 'Student Mess Food Safety and Hygiene Complaint Route' },
  { to: '/government-hostel-admission', label: 'Student Government Hostel Admission and Waiting-List Process Guide' },
  { to: '/wildlife-rescue-routing', label: 'Wildlife Rescue & Forest Department Routing' },
  { to: '/patient-medical-record-request', label: 'Patient Medical Record Copy Request Guide' },
  { to: '/hospital-grievance-escalation', label: 'Public Hospital Grievance & Escalation Guide' },
  { to: '/blood-bank-licence-directory', label: 'Blood Bank Licence & Availability Sources' },
  { to: '/electricity-connection-navigator', label: 'Electricity Connection, Load & Name Transfer Navigator' },
  { to: '/plastic-producer-responsibility', label: 'Plastic Waste Producer Responsibility Explainer' },
  { to: '/rooftop-solar-net-metering', label: 'Rooftop Solar Net-Metering Application Guide' },
  { to: '/lpg-connection-transfer-surrender', label: 'LPG Connection Transfer & Surrender Guide' },
  { to: '/public-bus-pass-comparison', label: 'Public Bus Pass Eligibility & Renewal Comparison' },
  { to: '/railway-divyangjan-assistance', label: 'Railway Divyangjan Assistance & Station Accessibility Guide' },
  { to: '/public-ferry-disruption-board', label: 'Public Ferry & Inland Water Transport Disruption Board' },
  { to: '/e-waste-collection-locator', label: 'E-Waste Collection & Take-Back Locator' },
  { to: '/biomedical-waste-authorisation', label: 'Biomedical Waste Facility Authorisation Guide' },
  { to: '/noise-permission-information', label: 'Noise Permission & Public Notice Viewer' },
  { to: '/construction-dust-complaint-guide', label: 'Construction Dust Complaint Evidence Guide' },
  { to: '/public-health-facility-board', label: 'Public Health Facility Service & Referral Board' },
  { to: '/animal-birth-control-schedule', label: 'Animal Birth Control Schedule & Coverage' },
  { to: '/clinical-establishment-lookup', label: 'Clinical Establishment Registration Lookup Guide' },
  { to: '/public-tree-permission-guide', label: 'Public Tree Pruning & Felling Permission Guide' },
  { to: '/municipal-desilting-schedule', label: 'Municipal Drain Desilting Schedule' },
  { to: '/public-toilet-feedback', label: 'Public Toilet Condition & Feedback' },
  { to: '/sewer-septic-service-guide', label: 'Sewer Connection & Septic Service Guide' },
  { to: '/municipal-water-connection-guide', label: 'Municipal Water Connection & Meter Guide' },
  { to: '/electricity-meter-testing-dispute', label: 'Electricity Meter Testing & Billing Dispute Guide' },
  { to: '/public-library-access', label: 'Student Public Library Membership and Digital Resource Access Guide' },
  { to: '/municipal-stormwater-reporting', label: 'Stormwater Drain Blockage Reporting Guide' },
  { to: '/placement-fee-fraud', label: 'Student Recruitment Drive Fee and Placement Fraud Awareness' },
  { to: '/placement-cell-standards', label: 'Student Placement Cell Service Standards and Complaint Route' },
  { to: '/campus-electricity-complaint', label: 'Student Campus Electricity and Power-Outage Service Complaint Guide' },
  { to: '/campus-water-sanitation', label: 'Student Campus Drinking Water and Sanitation Complaint Tracker' },
  { to: '/heatwave-shelter-directory', label: 'Heatwave & Cold-Wave Shelter Directory', icon: FileText },
  { to: '/public-evacuation-accessibility-audit', label: 'Evacuation Route Accessibility Audit', icon: Route },
  { to: '/animal-bite-official-care-locator', label: 'Animal Bite Official Care Locator', icon: BookOpen },
  { to: '/fire-safety-certificate-renewal-guide', label: 'Fire Safety Certificate Renewal Guide', icon: BookOpen },
  { to: '/official-government-helpline-verification-directory', label: 'Official Government Helpline Verification Directory', icon: BookOpen },
  { to: '/public-building-lift-breakdown-report', label: 'Public Building Lift Breakdown Report', icon: BookOpen },
  { to: '/government-office-appointment-rescheduling', label: 'Government Office Appointment Rescheduling', icon: BookOpen },
  { to: '/public-grievance-appeal-escalation-deadline', label: 'Public Grievance Appeal Escalation Deadline', icon: BookOpen },
  { to: '/rti-fee-payment-receipt-troubleshooter', label: 'RTI Fee Payment Receipt Troubleshooter', icon: BookOpen },
  { to: '/public-crematorium-booking', label: 'Public Crematorium & Burial Ground Booking', icon: FileText },
  { to: '/guides/student-exam-fee-reimbursement', label: 'Exam Fee Reimbursement Finder', icon: GraduationCap },
  { to: '/guides/student-coaching-attendance-continuity', label: 'Coaching Attendance & Continuity', icon: GraduationCap },
  { to: '/guides/student-coaching-centre-transfer', label: 'Coaching Centre Transfer', icon: GraduationCap },
  { to: '/public-research-fellowship-progress-certificate', label: 'Research Fellowship Progress Certificate', icon: GraduationCap },
  { to: '/municipal-footpath-obstruction-complaint', label: 'Footpath Obstruction Complaint Preparation', icon: MapPin },
  { to: '/public-library-membership-accessible-format', label: 'Public Library Membership & Accessible Formats', icon: BookOpen },
  { to: '/street-vendor-certificate-renewal-survey', label: 'Street Vendor Certificate Renewal & Survey', icon: Store },
  { to: '/public-cremation-ground-booking-fee-verification', label: 'Cremation Ground Booking & Fee Verification', icon: Building2 },
  { to: '/government-assistive-device-repair-maintenance', label: 'Assistive Device Repair & Maintenance', icon: Accessibility },
  { to: '/anganwadi-coverage-worker-contact-verification', label: 'Anganwadi Coverage & Worker Verification', icon: Users },
  { to: '/government-polytechnic-fee-concession-refund', label: 'Polytechnic Fee Concession & Refund', icon: GraduationCap },
  { to: '/land-record-certified-copy-preparation', label: 'Land Record Certified Copy Preparation', icon: Landmark },
  { to: '/maternity-benefit-status-escalation', label: 'Maternity Benefit Status & Escalation', icon: HeartHandshake },
  { to: '/government-scholarship-renewal-deadline-missing-documents', label: 'Scholarship Renewal & Missing Documents', icon: GraduationCap },
  { to: '/government-student-hostel-application-waitlist', label: 'Government Student Hostel Application & Waiting List', icon: School },
  { to: '/public-hospital-medical-record-copy-request', label: 'Public Hospital Medical Record Copy Request', icon: FileText },
  { to: '/domestic-worker-welfare-registration-benefits', label: 'Domestic Worker Welfare Registration & Benefits', icon: HeartHandshake },
  { to: '/birth-registration-correction', label: 'Birth Registration Correction Guide', icon: FileText },
  { to: '/government-document-download-signature-verification', label: 'Government Document Download Signature Verification', icon: BookOpen },
  { to: '/disaster-relief-compensation', label: 'Disaster Relief Compensation Guide', icon: FileText },
  { to: '/fire-noc-renewal', label: 'Fire NOC Renewal & Inspection Guide', icon: FileText },
  { to: '/community-facility-booking', label: 'Public Park & Community Facility Booking', icon: FileText },
  { to: '/public-toilet-accessibility-audit', label: 'Public Toilet Accessibility Audit Reporter', icon: FileText },
  { to: '/septic-worker-safety', label: 'Septic Tank Worker Safety & Provider Verification', icon: FileText },
  { to: '/water-bill-arrears-rebate', label: 'Municipal Water Bill Arrears & Rebate Guide', icon: FileText },
  { to: '/public-service-portal-accessibility-feedback', label: 'Public Service Portal Accessibility Feedback', icon: BookOpen },
  { to: '/land-map-discrepancy', label: 'Digitised Land Map Boundary Discrepancy Reporting', icon: FileText },
  { to: '/land-mutation-followup', label: 'Land Record Mutation Application & Status Follow-up', icon: FileText },
  { to: '/occupancy-completion-certificate', label: 'Occupancy & Completion Certificate Navigator', icon: FileText },
  { to: '/building-plan-approval', label: 'Municipal Building Plan Approval Status Guide', icon: FileText },
  { to: '/property-tax-objection', label: 'Municipal Property Tax Assessment Objection', icon: FileText },
  { to: '/vendor-digital-payment-grievance', label: 'Street Vendor Digital Payment Grievance', icon: FileText },
  { to: '/multilingual-government-form-glossary', label: 'Multilingual Government Form Glossary', icon: BookOpen },
  { to: '/migrant-worker-continuity', label: 'Migrant Worker Inter-State Document & Benefit Continuity', icon: FileText },
  { to: '/domestic-worker-welfare', label: 'Domestic Worker Welfare & Complaint Authority Finder', icon: FileText },
  { to: '/street-vendor-certificate', label: 'Street Vendor Certificate of Vending Process', icon: FileText },
  { to: '/gig-worker-security', label: 'Gig & Platform Worker Social-Security Directory', icon: FileText },
  { to: '/eshram-profile-correction', label: 'e-Shram Profile Correction & Service Handoff', icon: FileText },
  { to: '/construction-worker-welfare', label: 'Construction Worker Welfare Board Renewal', icon: FileText },
  { to: '/official-scheme-notice-archive', label: 'Official Scheme Notice Archive', icon: BookOpen },
  { to: '/ration-portability-troubleshooter', label: 'One Nation One Ration Card Portability Troubleshooter', icon: FileText },
  { to: '/ration-household-correction', label: 'Ration Card Household Member Correction Workflow', icon: FileText },
  { to: '/pds-inspection-disclosure', label: 'Public Distribution Shop Inspection & Stock Disclosure', icon: FileText },
  { to: '/international-support', label: 'International Support Navigator', icon: Globe2 },
  { to: '/nsoc26-guides', label: 'Guide', icon: BookOpen },
];

const Navbar = ({ initialOpen = false, defaultOpen } = {}) => {
  const [isOpen, setIsOpen] = useState(
    defaultOpen !== undefined ? defaultOpen : initialOpen
  );

  const [showOfflineModal, setShowOfflineModal] = useState(false);
  const [showSosModal, setShowSosModal] = useState(false);
  const [showVoiceNavModal, setShowVoiceNavModal] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const drawerRef = useRef(null);
  const menuButtonRef = useRef(null);

  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { t } = useLanguage();
  const { isOnline } = useNetwork();

  const navigate = useNavigate();
  const { pathname } = useLocation();

  const isServiceDetail = /^\/services\/[^/]+/.test(pathname);

  const normalizePath = useCallback((path) => {
    if (path.length > 1 && path.endsWith('/')) {
      return path.slice(0, -1);
    }
    return path;
  }, []);

  const normalizedPath = normalizePath(pathname);

  const isNavActive = useCallback(
    (target) => {
      const normalizedTarget = normalizePath(target);

      if (normalizedTarget === '/services' && isServiceDetail) {
        return true;
      }

      const aliases = PATH_ALIASES[normalizedTarget];
      if (aliases && aliases.includes(normalizedPath)) {
        return true;
      }

      if (PREFIX_TARGETS.has(normalizedTarget)) {
        return (
          normalizedPath === normalizedTarget ||
          normalizedPath.startsWith(`${normalizedTarget}/`)
        );
      }

      return normalizedPath === normalizedTarget;
    },
    [normalizedPath, isServiceDetail, normalizePath]
  );

  const [prevPathname, setPrevPathname] = useState(pathname);
  if (prevPathname !== pathname) {
    setPrevPathname(pathname);
    setIsOpen(false);
  }

  useEffect(() => {
    if (!isOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
        menuButtonRef.current?.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 1440) {
        setIsOpen(false);
      }
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (isOpen) {
      const firstFocusable = drawerRef.current?.querySelector(
        'a[href], button:not([disabled]), input:not([disabled])'
      );
      firstFocusable?.focus();
    }
  }, [isOpen]);

  const handleLogout = async () => {
    if (isLoggingOut) return;

    try {
      setIsLoggingOut(true);
      await logout();
      setIsOpen(false);
      navigate('/login', { replace: true });
    } catch (error) {
      logDiagnostic('Logout failed', error);
    } finally {
      setIsLoggingOut(false);
    }
  };

  const renderNavLink = ({
    to,
    label,
    icon: Icon,
    activeTarget,
    className = '',
    style = {},
    admin = false,
  }) => {
    const active = isNavActive(activeTarget || to);

    return (
      <Link
        key={to}
        to={to}
        onClick={() => setIsOpen(false)}
        className={`nav-drawer-link ${className} ${active ? 'is-active' : ''}`}
        aria-current={active ? 'page' : undefined}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.75rem',
          fontSize: '1rem',
          fontWeight: active ? '700' : '600',
          color: admin ? 'var(--accent-main)' : 'var(--text-primary)',
          textDecoration: 'none',
          padding: '0.7rem 0.85rem',
          borderRadius: '0.65rem',
          transition: 'background 0.2s ease, color 0.2s ease',
          ...style,
        }}
      >
        <span
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.75rem',
            minWidth: 0,
          }}
        >
          {Icon && <Icon size={19} strokeWidth={1.8} aria-hidden="true" />}
          <span>{label}</span>
        </span>

        {active ? (
          <NavCurrentState />
        ) : (
          <ChevronRight size={15} color="var(--text-tertiary)" aria-hidden="true" />
        )}
      </Link>
    );
  };

  return (
    <nav
      id="site-navigation"
      aria-label="Main Navigation"
      tabIndex="-1"
      className="nav-glass animate-fade-in"
    >
      <div
        className="container flex-between nav-container"
        style={{
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '1rem',
        }}
      >
        <Link
          to="/"
          className="nav-brand"
          aria-label="Civic Help Setu Home"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.75rem',
            fontWeight: '800',
            fontSize: 'clamp(1.1rem, 5vw, 1.5rem)',
            color: 'var(--text-primary)',
            minWidth: 0,
            textDecoration: 'none',
          }}
        >
          <div
            className="nav-brand__logo"
            style={{
              width: '2.5rem',
              height: '2.5rem',
              minWidth: '2.5rem',
              borderRadius: '0.75rem',
              background: 'var(--text-primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Shield
              size={20}
              color="var(--bg-main)"
              fill="currentColor"
              aria-hidden="true"
            />
          </div>

          <span
            className="nav-brand__text"
            style={{
              letterSpacing: '-0.02em',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {t('nav.brand', 'Civic Help Setu')}
          </span>
        </Link>

        <div
          className="nav-header-actions"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            flexShrink: 0,
          }}
        >
          <div
            className="desktop-nav-items"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
            }}
          >
            <button
              type="button"
              onClick={() => setShowOfflineModal(true)}
              aria-label={
                isOnline
                  ? 'Online. View offline cache status'
                  : 'Offline mode active. View cache status'
              }
              title={
                isOnline
                  ? 'Network Online - View Offline Cache'
                  : 'Offline Mode Active'
              }
              style={{
                minHeight: '44px',
                minWidth: '44px',
                padding: '0.4rem 0.65rem',
                background: isOnline
                  ? 'var(--glass-bg)'
                  : 'rgba(239, 68, 68, 0.15)',
                border: `1px solid ${
                  isOnline ? 'var(--border-main)' : 'rgba(239, 68, 68, 0.35)'
                }`,
                borderRadius: '99px',
                color: isOnline ? 'var(--text-secondary)' : '#ef4444',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                fontSize: '0.75rem',
                fontWeight: '600',
              }}
            >
              {isOnline ? (
                <>
                  <span
                    style={{
                      width: '8px',
                      height: '8px',
                      borderRadius: '50%',
                      background: '#10b981',
                    }}
                  />
                  <span>Online</span>
                </>
              ) : (
                <>
                  <WifiOff size={13} />
                  <span>Offline</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowSosModal(true)}
              aria-label="Open emergency helplines"
              title="Rapid Emergency Helplines"
              style={{
                minHeight: '44px',
                minWidth: '44px',
                padding: '0.4rem 0.65rem',
                borderRadius: '999px',
                border: '1px solid #ef4444',
                background: 'rgba(239, 68, 68, 0.12)',
                color: '#ef4444',
                fontSize: '0.78rem',
                fontWeight: '700',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem',
              }}
            >
              <PhoneCall size={14} />
              <span>SOS</span>
            </button>

            <button
              type="button"
              onClick={() => setShowVoiceNavModal(true)}
              className="top-navbar-theme-btn"
              title="Multilingual Voice Navigation"
              aria-label="Open multilingual voice navigation"
              style={{
                minHeight: '44px',
                minWidth: '44px',
                padding: '0.45rem',
                background: 'rgba(14, 165, 233, 0.1)',
                borderRadius: '50%',
                color: '#0284c7',
                border: 'none',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Mic size={18} />
            </button>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            className="top-navbar-theme-btn"
            title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            style={{
              minHeight: '44px',
              minWidth: '44px',
              padding: '0.45rem',
              background: 'var(--glass-bg-hover)',
              borderRadius: '50%',
              color: 'var(--text-primary)',
              border: 'none',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {theme === 'dark' ? (
              <Sun size={18} aria-hidden="true" />
            ) : (
              <Moon size={18} aria-hidden="true" />
            )}
          </button>

          <button
            ref={menuButtonRef}
            type="button"
            className="hamburger-toggle-btn"
            onClick={() => setIsOpen((prev) => !prev)}
            aria-label={isOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={isOpen}
            aria-controls="mobile-navigation-drawer"
            style={{
              minHeight: '44px',
              minWidth: '44px',
              padding: '0.45rem',
              background: 'var(--glass-bg-hover)',
              borderRadius: '50%',
              color: 'var(--text-primary)',
              border: 'none',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {isOpen ? <X size={24} aria-hidden="true" /> : <Menu size={24} aria-hidden="true" />}
          </button>
        </div>
      </div>

      {isOpen && (
        <>
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={() => {
              setIsOpen(false);
              menuButtonRef.current?.focus();
            }}
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 998,
              background: 'rgba(0, 0, 0, 0.35)',
              border: 'none',
              cursor: 'default',
            }}
          />

          <div
            id="mobile-navigation-drawer"
            ref={drawerRef}
            className="mobile-drawer-dropdown"
            role="region"
            aria-label="Navigation menu"
            style={{
              position: 'absolute',
              top: '100%',
              right: 0,
              zIndex: 999,
              background: 'var(--bg-secondary)',
              padding: '1.25rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '1rem',
              borderTop: '1px solid var(--border-main)',
              borderRadius: '0 0 1rem 1rem',
              boxShadow: '0 15px 40px rgba(0,0,0,0.16)',
              maxHeight: 'calc(100dvh - 5rem)',
              overflowY: 'auto',
              overscrollBehavior: 'contain',
              width: 'min(100%, 450px)',
              maxWidth: '450px',
            }}
          >
            <MobileDrawerCloseControl
              onClose={() => {
                setIsOpen(false);
                menuButtonRef.current?.focus();
              }}
            />

            {user && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.75rem',
                  paddingBottom: '1rem',
                  borderBottom: '1px solid var(--border-main)',
                }}
              >
                {user.imageUrl ? (
                  <img
                    src={user.imageUrl}
                    alt=""
                    style={{
                      width: '42px',
                      height: '42px',
                      borderRadius: '50%',
                      objectFit: 'cover',
                    }}
                  />
                ) : (
                  <User size={30} color="var(--accent-main)" />
                )}

                <div style={{ minWidth: 0 }}>
                  <p style={{ fontWeight: '700', color: 'var(--text-primary)', margin: 0 }}>
                    {user.username || 'Citizen'}
                  </p>
                  <p
                    style={{
                      fontSize: '0.8rem',
                      color: 'var(--text-tertiary)',
                      margin: '0.2rem 0 0',
                      overflowWrap: 'anywhere',
                    }}
                  >
                    {user.email || user.role}
                  </p>
                </div>
              </div>
            )}

            <div
              className="mobile-only-tools"
              style={{
                flexDirection: 'column',
                gap: '0.6rem',
                width: '100%',
              }}
            >
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, 1fr)',
                  gap: '0.5rem',
                  alignItems: 'center',
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setShowSosModal(true);
                    setIsOpen(false);
                  }}
                  style={{
                    minHeight: '44px',
                    padding: '0.4rem 0.5rem',
                    borderRadius: '99px',
                    border: '1px solid #ef4444',
                    background: 'rgba(239, 68, 68, 0.12)',
                    color: '#ef4444',
                    fontSize: '0.75rem',
                    fontWeight: '700',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.3rem',
                  }}
                >
                  <PhoneCall size={13} />
                  <span>SOS</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowOfflineModal(true);
                    setIsOpen(false);
                  }}
                  style={{
                    minHeight: '44px',
                    padding: '0.4rem 0.5rem',
                    borderRadius: '99px',
                    border: `1px solid ${
                      isOnline ? 'var(--border-main)' : 'rgba(239, 68, 68, 0.35)'
                    }`,
                    background: isOnline ? 'var(--glass-bg)' : 'rgba(239, 68, 68, 0.15)',
                    color: isOnline ? 'var(--text-secondary)' : '#ef4444',
                    fontSize: '0.8rem',
                    fontWeight: '600',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.3rem',
                  }}
                >
                  {isOnline ? (
                    <span
                      style={{
                        width: '7px',
                        height: '7px',
                        borderRadius: '50%',
                        background: '#10b981',
                        display: 'inline-block',
                      }}
                    />
                  ) : (
                    <WifiOff size={13} style={{ color: '#ef4444' }} />
                  )}
                  <span>{isOnline ? 'Online' : 'Offline'}</span>
                </button>
              </div>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.85rem',
                width: '100%',
              }}
            >
              <div
                style={{
                  flex: 1,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <div
                  style={{
                    width: '100%',
                    display: 'flex',
                    justifyContent: 'center',
                  }}
                >
                  <VoiceSearchInput
                    onTranscript={(transcript) => {
                      setIsOpen(false);
                      navigate(`/services?q=${encodeURIComponent(transcript)}`);
                    }}
                    onServiceMatched={(match) => {
                      if (match?.targetServiceId) {
                        setIsOpen(false);
                        navigate(`/services/${match.targetServiceId}`);
                      }
                    }}
                  />
                </div>
              </div>

              <div
                style={{
                  flex: 1,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  background: 'var(--glass-bg)',
                  padding: '0.25rem 0.3rem',
                  borderRadius: '99px',
                  border: '1px solid var(--border-main)',
                }}
              >
                <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                  {t('nav.language', 'Language')}
                </span>
                <LanguageSwitcher variant="mobile" />
              </div>
            </div>

            <div
              className="drawer-accessibility-panel"
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '0.65rem',
                width: '100%',
                paddingBottom: '0.85rem',
                borderBottom: '1px solid var(--border-main)',
              }}
            >
              <p
                style={{
                  fontSize: '0.75rem',
                  fontWeight: '700',
                  color: 'var(--text-tertiary)',
                  textTransform: 'uppercase',
                  letterSpacing: '0.06em',
                  margin: 0,
                }}
              >
                Accessibility
              </p>

              <div
                style={{
                  display: 'flex',
                  gap: '0.75rem',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                }}
              >
                <PlainLanguageToggle />
                {isServiceDetail && <FocusModeNavToggle />}
              </div>
            </div>

            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '0.25rem',
              }}
            >
              <p
                style={{
                  fontSize: '0.75rem',
                  fontWeight: '700',
                  color: 'var(--text-tertiary)',
                  textTransform: 'uppercase',
                  letterSpacing: '0.06em',
                  margin: '0 0 0.4rem',
                  padding: '0 0.85rem',
                }}
              >
                Explore
              </p>

              {renderNavLink({
                to: '/services',
                label: t('nav.services', 'Services'),
                icon: BookOpen,
              })}

              {renderNavLink({
                to: '/guides/inter-state-address-change',
                label: 'Inter-State Address Change Checklist',
                icon: MapPin,
              })}

              {renderNavLink({
                to: '/caregiver-benefits',
                activeTarget: '/caregiver-benefits',
                label: t('nav.caregiverBenefits', 'Caregiver Benefit Directory'),
                icon: HeartHandshake,
              })}

              {renderNavLink({
                to: '/samarth-navigator',
                activeTarget: '/samarth-navigator',
                label: t('nav.samarthNavigator', 'Samarth Respite-Care Navigator'),
                icon: Home,
              })}
              {renderNavLink({
                to: '/one-nation-one-ration-card-portability',
                activeTarget: '/one-nation-one-ration-card-portability',
                label: 'One Nation One Ration Card Portability',
                icon: BookOpen,
              })}

              {renderNavLink({
                to: '/gharaunda-guide',
                activeTarget: '/gharaunda-guide',
                label: t('nav.gharaundaGuide', 'Gharaunda Adult Group-Home Guide'),
                icon: Building2,
              })}

              {renderNavLink({
                to: '/legal-guardianship-planner',
                activeTarget: '/legal-guardianship-planner',
                label: t('nav.legalGuardianshipPlanner', 'Legal Guardianship LLC Planner'),
                icon: Scale,
              })}

              {renderNavLink({
                to: '/scholarship-reconciliation',
                activeTarget: '/scholarship-reconciliation',
                label: t('nav.scholarshipReconciliation', 'Scholarship Reconciliation'),
                icon: GraduationCap,
              })}

              {renderNavLink({
                to: '/benefit-payment-reversal',
                activeTarget: '/benefit-payment-reversal',
                label: t('nav.benefitPaymentReversal', 'Benefit Payment Reversal'),
                icon: ReceiptText,
              })}

              {renderNavLink({
                to: '/offline-emergency-card',
                activeTarget: '/offline-emergency-card',
                label: t('nav.offlineEmergencyCard', 'Offline Emergency Card'),
                icon: ShieldCheck,
              })}

              {renderNavLink({
                to: '/acronyms',
                label: 'Acronyms',
                icon: FileText,
              })}

              {renderNavLink({
                to: '/eligibility',
                label: 'Eligibility Checker',
                icon: Shield,
              })}

              {renderNavLink({
                to: '/nearby',
                activeTarget: '/nearby',
                label: t('nav.nearby', 'Nearby Centers'),
                icon: MapPin,
              })}
              {renderNavLink({
                to: '/birth-record-parent-detail-correction',
                activeTarget: '/birth-record-parent-detail-correction',
                label: 'Birth Record Parent Detail Correction',
                icon: BookOpen,
              })}

              {renderNavLink({
                to: '/office-token-monitor',
                activeTarget: '/office-token-monitor',
                label: t('nav.officeTokenMonitor', 'Office Token & Disruption Monitor'),
                icon: MonitorCheck,
              })}

              {renderNavLink({
                to: '/crematorium-directory',
                label: 'Crematorium Directory',
                icon: Users,
              })}

              {renderNavLink({
                to: '/cremation-booking-fee-audit',
                label: 'Cremation Fee & Receipt Audit',
                icon: ReceiptText,
              })}

              {renderNavLink({
                to: '/weighbridge-calibration-guide',
                activeTarget: '/weighbridge-calibration-guide',
                label: t('nav.weighbridgeCalibration', 'Weighbridge & Market Measurement'),
                icon: Scale,
              })}

              {renderNavLink({
                to: '/water-tanker',
                label: 'Water Tanker Tracker',
                icon: Droplets,
              })}

              {renderNavLink({
                to: '/cooperative-housing',
                activeTarget: '/cooperative-housing',
                label: t('nav.cooperativeHousing', 'Cooperative Housing & Registrar'),
                icon: Building2,
              })}

              {renderNavLink({
                to: '/data-quality-lineage',
                activeTarget: '/data-quality-lineage',
                label: t('nav.dataQualityPortal', 'Public Data Quality & Lineage'),
                icon: Database,
              })}

              {renderNavLink({
                to: '/irrigation-canal',
                activeTarget: '/irrigation-canal',
                label: t('nav.irrigationCanal', 'Irrigation Canal Rotation & Grievance'),
                icon: Droplets,
              })}

              {renderNavLink({
                to: '/utility-meter-evidence',
                activeTarget: '/utility-meter-evidence',
                label: t('nav.utilityMeterEvidence', 'Meter & Estimated Bill Evidence'),
                icon: ReceiptText,
              })}

              {renderNavLink({
                to: '/up-heatwave-relief',
                label: t('nav.heatwaveRelief', 'UP Heatwave & Cooling Map'),
                icon: Sun,
              })}

              {renderNavLink({
                to: '/heatwave-action-dashboard',
                label: t('nav.heatwaveActionDashboard', 'Heatwave Action Dashboard'),
                icon: Sun,
              })}
              {renderNavLink({
                to: '/school-transfer-certificate-follow-up',
                activeTarget: '/school-transfer-certificate-follow-up',
                label: 'School Transfer Certificate Follow Up',
                icon: BookOpen,
              })}

              {renderNavLink({
                to: '/learn/heat-equity-detective',
                activeTarget: '/learn/heat-equity-detective',
                label: t('nav.heatEquityDetective', 'Heat Equity Detective'),
                icon: Trees,
              })}

              {renderNavLink({
                to: '/water-quality',
                label: 'Water Quality Register',
                icon: Droplets,
              })}

              {renderNavLink({
                to: '/water-standpost-repair',
                label: 'Water Standpost Repair',
                icon: Droplets,
              })}

              {renderNavLink({
                to: '/water-commons-simulator',
                label: t('nav.waterCommonsSimulator', 'Local Water Commons Simulation'),
                icon: Droplets,
              })}

              {renderNavLink({
                to: '/groundwater-compliance',
                label: 'Groundwater & Borewell Compliance',
                icon: Droplets,
              })}

              {renderNavLink({
                to: '/pds-shops',
                label: 'Fair Price Shops (PDS)',
                icon: Store,
              })}

              {renderNavLink({
                to: '/pds-epos-case-builder',
                activeTarget: '/pds-epos-case-builder',
                label: t('nav.pdsEposCaseBuilder', 'PDS ePoS & Ration Denial'),
                icon: Store,
              })}

              {renderNavLink({
                to: '/school-disability-accommodation-planner',
                activeTarget: '/school-disability-accommodation-planner',
                label: 'School Disability Accommodation Planner',
                icon: BookOpen,
              })}

              {renderNavLink({
                to: '/community-facilities',
                label: 'Community Facilities',
                icon: Home,
              })}

              {renderNavLink({
                to: '/community-hall-dispute-assistant',
                activeTarget: '/community-hall-dispute-assistant',
                label: t('nav.communityHallDispute', 'Community Hall Fee & Dispute Assistant'),
                icon: Landmark,
              })}

              {renderNavLink({
                to: '/neighbourhood-resource-exchange',
                label: t('nav.neighbourhoodResource', 'Neighbourhood Resource Exchange'),
                icon: Gift,
              })}

              {renderNavLink({
                to: '/public-toilets',
                label: 'Public Toilets',
                icon: MapPin,
              })}

              {renderNavLink({
                to: '/public-toilet-audit-network',
                activeTarget: '/public-toilet-audit-network',
                label: t('nav.toiletAuditNetwork', 'Toilet Audit Network'),
                icon: ShieldCheck,
              })}

              {renderNavLink({
                to: '/library-directory',
                label: 'Public Libraries',
                icon: BookOpen,
              })}

              {renderNavLink({
                to: '/early-intervention-directory',
                activeTarget: '/early-intervention-directory',
                label: t('nav.earlyInterventionDirectory', 'Early Intervention & Support'),
                icon: HeartPulse,
              })}

              {renderNavLink({
                to: '/ddrs-directory',
                activeTarget: '/ddrs-directory',
                label: t('nav.ddrsDirectory', 'DDRS Service Provider Directory'),
                icon: HeartHandshake,
              })}

              {renderNavLink({
                to: '/product-recalls',
                activeTarget: '/product-recalls',
                label: t('nav.productRecalls', 'Product Recalls & Alerts'),
                icon: ShieldAlert,
              })}
              {renderNavLink({
                to: '/scholarship-payment-troubleshooter',
                activeTarget: '/scholarship-payment-troubleshooter',
                label: 'Scholarship Payment Troubleshooter',
                icon: BookOpen,
              })}

              {renderNavLink({
                to: '/inclusive-education-locator',
                label: 'Inclusive Education Locator',
                icon: GraduationCap,
              })}

              {renderNavLink({
                to: '/unclaimed-property-guide',
                label: 'Unclaimed Property Guide',
                icon: Landmark,
              })}

              {renderNavLink({
                to: '/fare-revision-explainer',
                label: t('nav.fareRevisionExplainer', 'Transit Fare Revision Explainer'),
                icon: MapPin,
              })}

              {renderNavLink({
                to: '/bus-pass-navigator',
                activeTarget: '/bus-pass-navigator',
                label: t('nav.busPassNavigator', 'Bus Pass & Concession Navigator'),
                icon: BusFront,
              })}

              {renderNavLink({
                to: '/school-transfer-guide',
                label: 'School Transfer & Equivalence',
                icon: GraduationCap,
              })}

              {renderNavLink({
                to: '/school-continuity-planner',
                label: 'School Continuity Planner',
                icon: ClipboardList,
              })}

              {renderNavLink({
                to: '/exam-accommodation-planner',
                label: 'Exam Accommodation Planner',
                icon: FileText,
              })}

              {renderNavLink({
                to: '/women-disability-support',
                label: t('nav.womenDisabilitySupport', 'Women & Disability Support'),
                icon: HeartHandshake,
              })}
              {renderNavLink({
                to: '/college-migration-eligibility-guide',
                activeTarget: '/college-migration-eligibility-guide',
                label: 'College Migration Eligibility Guide',
                icon: BookOpen,
              })}

              {renderNavLink({
                to: '/niramaya-guide',
                label: t('nav.niramayaGuide', 'Niramaya Health Insurance'),
                icon: HeartPulse,
              })}

              {renderNavLink({
                to: '/public-health-insurance-guide',
                activeTarget: '/public-health-insurance-guide',
                label: t('nav.publicHealthEntitlementGuide', 'Disability Public Health Coverage'),
                icon: HeartPulse,
              })}

              {renderNavLink({
                to: '/disability-tax-deduction',
                activeTarget: '/disability-tax-deduction',
                label: t('nav.disabilityTaxDeduction', 'Disability Tax Deductions'),
                icon: ReceiptText,
              })}

              {renderNavLink({
                to: '/pwd-disaster-support',
                activeTarget: '/pwd-disaster-support',
                label: t('nav.pwdDisasterSupport', 'PwD Disaster & Device Support'),
                icon: ShieldAlert,
              })}

              {renderNavLink({
                to: '/tenders',
                label: t('nav.tenders', 'Tender Readiness'),
                icon: FileText,
              })}

              {renderNavLink({
                to: '/public-works-tracker',
                label: t('nav.publicWorksTracker', 'Public Works Milestones'),
                icon: ClipboardList,
              })}
              {renderNavLink({
                to: '/public-exam-access-support-request',
                activeTarget: '/public-exam-access-support-request',
                label: 'Public Exam Access Support Request',
                icon: BookOpen,
              })}

              {renderNavLink({
                to: '/trade-licence-noc-planner',
                label: t('nav.tradeLicenceNocPlanner', 'Trade Licence & NOC Planner'),
                icon: Store,
              })}

              {renderNavLink({
                to: '/fee-evidence',
                activeTarget: '/fee-evidence',
                label: 'Fee Evidence Assistant',
                icon: ReceiptText,
              })}

              {renderNavLink({
                to: '/parking-fee-dispute',
                activeTarget: '/parking-fee-dispute',
                label: t('nav.parkingFeeDispute', 'Parking Fee & Receipt Check'),
                icon: ReceiptText,
              })}

              {renderNavLink({
                to: '/rental-checklist',
                label: t('nav.rentalChecklist', 'Rental Checklist'),
                icon: KeyRound,
              })}

              {renderNavLink({
                to: '/address-change-planner',
                label: t('nav.addressChange', 'Address Change Planner'),
                icon: Navigation,
              })}

              {renderNavLink({
                to: '/safe-migration-game',
                label: t('nav.safeMigrationGame', 'Safe Migration Planning Game'),
                icon: Compass,
              })}

              {renderNavLink({
                to: '/form-field-explainer',
                label: t('nav.formExplainer', 'Form Field Explainer'),
                icon: HelpCircle,
              })}
              {renderNavLink({
                to: '/apprenticeship-profile-correction',
                activeTarget: '/apprenticeship-profile-correction',
                label: 'Apprenticeship Profile Correction',
                icon: BookOpen,
              })}
              {renderNavLink({
                to: '/apprenticeship-certificate-navigator',
                activeTarget: '/apprenticeship-certificate-navigator',
                label: 'Apprenticeship Certificate Navigator',
                icon: ShieldCheck,
              })}

              {renderNavLink({
                to: '/citizen-drafts',
                label: 'Citizen Drafts & Sync',
                icon: FileText,
              })}

              {renderNavLink({
                to: '/provenance',
                label: 'Data Lineage',
                icon: GitFork,
              })}

              {renderNavLink({
                to: '/learn/civic-rights-escape-room',
                activeTarget: '/learn/civic-rights-escape-room',
                label: t('nav.civicRightsEscapeRoom', 'Civic Rights Escape Room'),
                icon: KeyRound,
              })}

              {renderNavLink({
                to: '/cyber-safety-escape-room',
                label: t('nav.cyberSafetyEscapeRoom', 'Cyber-Safety Escape Room'),
                icon: ShieldAlert,
              })}

              {renderNavLink({
                to: '/learn/impact-evaluation-lab',
                activeTarget: '/learn/impact-evaluation-lab',
                label: t('nav.impactEvaluationLab', 'Impact Evaluation Lab'),
                icon: Scale,
              })}

              {renderNavLink({
                to: '/learn/forensics-lab',
                activeTarget: '/learn/forensics-lab',
                label: t('nav.forensicsLab', 'Civic Data Forensics Lab'),
                icon: Scale,
              })}

              {renderNavLink({
                to: '/learn/civic-evidence-redaction-puzzle',
                activeTarget: '/learn/civic-evidence-redaction-puzzle',
                label: t('nav.evidenceRedactionPuzzle', 'Evidence Redaction Puzzle'),
                icon: EyeOff,
              })}

              {renderNavLink({
                to: '/counter-demand',
                label: t('nav.counterDemand', 'Counter Demand & Staffing'),
                icon: BarChart2,
              })}

              {renderNavLink({
                to: '/learn/bias-investigation',
                activeTarget: '/learn/bias-investigation',
                label: t('nav.biasInvestigation', 'Data Bias Investigation'),
                icon: Database,
              })}

              {renderNavLink({
                to: '/surveys',
                label: 'Civic Surveys',
                icon: FileText,
              })}

              {renderNavLink({
                to: '/learn/translation-quality-tournament',
                activeTarget: '/learn/translation-quality-tournament',
                label: t('nav.translationTournament', 'Translation Tournament'),
                icon: Languages,
              })}

              {renderNavLink({
                to: '/learn/public-asset-mystery',
                activeTarget: '/learn/public-asset-mystery',
                label: t('nav.publicAssetMystery', 'Public Asset Mystery'),
                icon: Landmark,
              })}
              {renderNavLink({
                to: '/workplace-creche-access-complaints',
                activeTarget: '/workplace-creche-access-complaints',
                label: 'Workplace Creche Access Complaints',
                icon: BookOpen,
              })}

              {renderNavLink({
                to: '/learn/pollution-evidence-quest',
                activeTarget: '/learn/pollution-evidence-quest',
                label: t('nav.pollutionEvidenceQuest', 'Pollution Evidence Quest'),
                icon: Leaf,
              })}

              {renderNavLink({
                to: '/learn/data-interoperability-quest',
                activeTarget: '/learn/data-interoperability-quest',
                label: t('nav.dataInteroperabilityQuest', 'Data Interoperability Quest'),
                icon: GitCompare,
              })}

              {renderNavLink({
                to: '/learn/kiosk-usability',
                activeTarget: '/learn/kiosk-usability',
                label: t('nav.kioskUsability', 'Kiosk Usability Lab'),
                icon: MonitorCheck,
              })}

              {renderNavLink({
                to: '/evidence-bundles',
                label: 'Evidence Bundles',
                icon: FolderLock,
              })}

              {renderNavLink({
                to: '/data-clean-room',
                label: 'Data Clean Room',
                icon: Shield,
              })}

              {renderNavLink({
                to: '/up-jan-sunwai',
                label: t('nav.upJanSunwai', 'UP Jan Sunwai & Hearings'),
                icon: Calendar,
              })}
              {renderNavLink({
                to: '/maternity-benefit-readiness-planner',
                activeTarget: '/maternity-benefit-readiness-planner',
                label: 'Maternity Benefit Readiness Planner',
                icon: BookOpen,
              })}

              {renderNavLink({
                to: '/environmental-consultation-builder',
                label: t('nav.environmentalConsultationBuilder', 'EIA Consultation Builder'),
                icon: Leaf,
              })}

              {renderNavLink({
                to: '/continuity-planner',
                activeTarget: '/continuity-planner',
                label: t('nav.continuityPlanner', 'Continuity & Drills'),
                icon: ShieldAlert,
              })}

              {renderNavLink({
                to: '/senior-citizen-tribunal',
                label: 'Senior Citizen Tribunal',
                icon: Scale,
              })}

              {renderNavLink({
                to: '/rera-dispute-workspace',
                label: 'RERA Homebuyer Rights',
                icon: Building2,
              })}

              {renderNavLink({
                to: '/stray-animal-workspace',
                label: 'Stray Animal & Rabies PEP',
                icon: HeartHandshake,
              })}

              {renderNavLink({
                to: '/animal-carcass-removal',
                label: 'Carcass Removal & Receipt',
                icon: ShieldAlert,
              })}
              {renderNavLink({
                to: '/unorganised-worker-profile-update',
                activeTarget: '/unorganised-worker-profile-update',
                label: 'Unorganised Worker Profile Update',
                icon: BookOpen,
              })}

              {renderNavLink({
                to: '/noise-pollution-workspace',
                label: 'Noise Pollution & Curfew',
                icon: Volume2,
              })}

              {renderNavLink({
                to: '/solid-waste-workspace',
                label: 'Solid Waste & NGT',
                icon: Recycle,
              })}

              {renderNavLink({
                to: '/route-planning',
                label: 'Route Planning & Audit',
                icon: Route,
              })}

              {renderNavLink({
                to: '/bus-contract-performance',
                label: t('nav.busContractPortal', 'Bus Contract & Missed Trips'),
                icon: Route,
              })}

              {renderNavLink({
                to: '/clinical-establishment-workspace',
                label: 'Clinical Establishment & Patient Rights',
                icon: HeartPulse,
              })}

              {renderNavLink({
                to: '/clinical-establishment-explorer',
                activeTarget: '/clinical-establishment-explorer',
                label: 'Clinical Establishment & Facility Explorer',
                icon: HeartPulse,
              })}

              {renderNavLink({
                to: '/patient-rights-workflow',
                activeTarget: '/patient-rights-workflow',
                label: 'Patient Rights & Medical Record Access',
                icon: HeartPulse,
              })}

              {renderNavLink({
                to: '/medicine-price-control',
                activeTarget: '/medicine-price-control',
                label: 'Medicine Price-Control & Essential Drugs',
                icon: HeartPulse,
              })}
              {renderNavLink({
                to: '/construction-worker-benefit-tracker',
                activeTarget: '/construction-worker-benefit-tracker',
                label: 'Construction Worker Benefit Tracker',
                icon: BookOpen,
              })}

              {renderNavLink({
                to: '/learn/discharge-continuity-simulator',
                activeTarget: '/learn/discharge-continuity-simulator',
                label: t('nav.dischargeContinuitySimulator', 'Discharge Continuity Simulator'),
                icon: HeartPulse,
              })}

              {renderNavLink({
                to: '/outbreak-info-simulator',
                label: t('nav.outbreakSimulator', 'Outbreak Info Simulator'),
                icon: Radio,
              })}

              {renderNavLink({
                to: '/electricity-consumer-workspace',
                label: 'Electricity & Consumer Rights',
                icon: Zap,
              })}
              {renderNavLink({
                to: '/community-energy-simulator',
                label: t('nav.energySimulator', 'Community Energy Simulator'),
                icon: Sun,
              })}
              {renderNavLink({
                to: '/misinformation-triage-arena',
                label: t('nav.misinformationTriage', 'Misinformation Triage Arena'),
                icon: ShieldCheck,
              })}
              {renderNavLink({
                to: '/forest-commons-game',
                label: t('nav.forestCommonsGame', 'Forest Commons Game'),
                icon: Trees,
              })}
              {renderNavLink({
                to: '/public-hospital-medical-record-copy-request',
                activeTarget: '/public-hospital-medical-record-copy-request',
                label: 'Public Hospital Medical Record Copy Request',
                icon: BookOpen,
              })}
              {renderNavLink({
                to: '/transit-rescue-game',
                label: t('nav.transitRescueGame', 'Transit Network Rescue'),
                icon: Route,
              })}
              {renderNavLink({
                to: '/civic-language-decoder',
                label: t('nav.civicLanguageDecoder', 'Civic Language Decoder'),
                icon: Languages,
              })}
              {renderNavLink({ to: '/accessibility-audit-workspace', label: 'Universal Accessibility Audit', icon: Scale })}
              {renderNavLink({ to: '/accessibility-tracker', label: 'Accessibility Complaint Tracker', icon: Scale })}
              {renderNavLink({
                to: '/disability-grievance-navigator',
                label: t('nav.disabilityGrievanceNavigator', 'Disability Grievance & Commissioner Navigator'),
                icon: Scale,
              })}
              {renderNavLink({
                to: '/accessibility-caption-quest',
                label: t('nav.captionQuest', 'Accessibility Caption Quest'),
                icon: Captions,
              })}
              {renderNavLink({
                to: '/public-hospital-referral-follow-up',
                activeTarget: '/public-hospital-referral-follow-up',
                label: 'Public Hospital Referral Follow Up',
                icon: BookOpen,
              })}
              {renderNavLink({
                to: '/accessibility-route-builder',
                label: t('nav.accessibilityRouteBuilder', 'Accessibility Route Builder'),
                icon: Route,
              })}
              {renderNavLink({
                to: '/disability-benefit-simulator',
                activeTarget: '/disability-benefit-simulator',
                label: t('nav.disabilitySimulator', 'Disability Benefit Simulator'),
                icon: HeartHandshake,
              })}
              {renderNavLink({ to: '/dark-patterns-workspace', label: 'Dark Patterns & Consumer Redressal', icon: Scale })}
              {renderNavLink({
                to: '/street-vendor-workspace',
                label: 'Street Vendor Rights & TVC',
                icon: Store,
              })}

              {renderNavLink({
                to: '/rte-quota-workspace',
                label: 'RTE Quota & Child Rights',
                icon: GraduationCap,
              })}

              {renderNavLink({
                to: '/evidence-dossier',
                label: 'Evidence Dossier & Integrity',
                icon: FolderLock,
              })}
              {renderNavLink({
                to: '/public-ambulance-service-feedback',
                activeTarget: '/public-ambulance-service-feedback',
                label: 'Public Ambulance Service Feedback',
                icon: BookOpen,
              })}
              {renderNavLink({
                to: '/legal-sources',
                label: 'Legal Source Review',
                icon: Scale,
              })}
              {renderNavLink({
                to: '/public-data-viz-challenge',
                label: t('nav.dataVizChallenge', 'Data Visualisation Challenge'),
                icon: BarChart2,
              })}
              {renderNavLink({
                to: '/rti-request-design-studio',
                label: t('nav.rtiDesignStudio', 'RTI Request Design Studio'),
                icon: FileSearch,
              })}
              {renderNavLink({
                to: '/tenants',
                label: 'Authority Workspaces',
                icon: Building2,
              })}

              {renderNavLink({
                to: '/synthetic-datasets',
                label: 'Synthetic Dataset Generator',
                icon: Database,
              })}

              {renderNavLink({
                to: '/civic-data-api',
                label: 'Civic Data API',
                icon: KeyRound,
              })}
              {renderNavLink({
                to: '/vaccination-record-correction',
                activeTarget: '/vaccination-record-correction',
                label: 'Vaccination Record Correction',
                icon: BookOpen,
              })}

              {renderNavLink({
                to: '/track',
                label: t('nav.track', 'Track Status'),
                icon: Settings,
              })}

              {renderNavLink({
                to: '/civic-works',
                label: t('nav.civicWorks', 'Ward Public Works'),
                icon: Users,
              })}

              {renderNavLink({
                to: '/micro-volunteer-board',
                activeTarget: '/micro-volunteer',
                label: t('nav.microVolunteer', 'Micro-Volunteer Board'),
                icon: ClipboardList,
              })}

              {renderNavLink({
                to: '/public-projects',
                activeTarget: '/public-projects',
                label: 'Public Project Timeline',
                icon: Building2,
              })}

              {renderNavLink({
                to: '/site-diary-investigator',
                label: t('nav.siteDiaryInvestigator', 'Site Diary Investigator'),
                icon: ClipboardList,
              })}

              {renderNavLink({
                to: '/volunteer',
                label: t('nav.volunteer', 'Volunteer Coordination'),
                icon: KeyRound,
              })}
              {renderNavLink({
                to: '/new-water-connection-application',
                activeTarget: '/new-water-connection-application',
                label: 'New Water Connection Application',
                icon: BookOpen,
              })}

              {renderNavLink({
                to: '/ward-budget',
                label: t('nav.wardBudget', 'Ward Budget & Deliberation'),
                icon: Users,
              })}

              {renderNavLink({
                to: '/public-hearing-roleplay-studio',
                label: t('nav.publicHearingRoleplayStudio', 'Public Hearing Roleplay Studio'),
                icon: Scale,
              })}

              {renderNavLink({
                to: '/federated-data',
                activeTarget: '/federated-data',
                label: t('nav.federatedData', 'Federated Civic Data'),
                icon: Database,
              })}

              {renderNavLink({
                to: '/open-contracting',
                label: t('nav.openContracting', 'Procurement Red Flags'),
                icon: ShieldAlert,
              })}

              {renderNavLink({
                to: '/municipal-contract-monitor',
                label: t('nav.municipalContractMonitor', 'Municipal Contract Monitor'),
                icon: FileText,
              })}

              {renderNavLink({
                to: '/road-safety',
                label: t('nav.roadSafety', 'Road Safety Blackspots'),
                icon: AlertTriangle,
              })}
              {renderNavLink({
                to: '/water-interruption-tanker-request-directory',
                activeTarget: '/water-interruption-tanker-request-directory',
                label: 'Water Interruption Tanker Request Directory',
                icon: BookOpen,
              })}

              {renderNavLink({
                to: '/flood-board',
                label: t('nav.floodBoard', 'UP Flood & Drain Response'),
                icon: Droplets,
              })}

              {renderNavLink({
                to: '/stormwater-accountability',
                activeTarget: '/stormwater-accountability',
                label: t('nav.stormwaterAccountability', 'Stormwater Accountability'),
                icon: Droplets,
              })}

              {renderNavLink({
                to: '/school-zone-safety',
                label: t('nav.schoolZoneSafety', 'School Zone Safety'),
                icon: School,
              })}

              {renderNavLink({
                to: '/pedestrian-barrier-map',
                label: t('nav.pedestrianBarriers', 'Pedestrian Barrier Map'),
                icon: Navigation,
              })}

              {renderNavLink({
                to: '/tree-health',
                activeTarget: '/tree-health',
                label: t('nav.treeHealth', 'Tree Health Inventory'),
                icon: Trees,
              })}

              {renderNavLink({
                to: '/learn/climate-adaptation-town-planner',
                activeTarget: '/learn/climate-adaptation-town-planner',
                label: t('nav.climateTownPlanner', 'Climate Adaptation Town Planner'),
                icon: Trees,
              })}

              {renderNavLink({
                to: '/streetlights',
                activeTarget: '/streetlights',
                label: t('nav.streetlights', 'Streetlight Outages'),
                icon: Lightbulb,
              })}

              {renderNavLink({
                to: '/relief-operations',
                activeTarget: '/relief-operations',
                label: t('nav.reliefOperations', 'Disaster Relief Operations'),
                icon: HeartHandshake,
              })}

              {renderNavLink({
                to: '/ghg-inventory',
                activeTarget: '/ghg-inventory',
                label: t('nav.ghgInventory', 'GHG Inventory'),
                icon: Leaf,
              })}

              {renderNavLink({
                to: '/assistant',
                label: t('nav.assistant', 'AI Assistant'),
                icon: Bot,
              })}

              {renderNavLink({
                to: '/translation-workspace',
                label: t('nav.translationWorkspace', 'Translation Workspace'),
                icon: KeyRound,
              })}

              {renderNavLink({ to: '/student-income-certificate-guide', label: 'Student Income Certificate Guide', icon: GraduationCap })}

              {renderNavLink({ to: '/campus-road-safety', label: 'Student Road Safety and Traffic Hazard Reporting Near Institutions', activeTarget: '/campus-road-safety' })}

              {renderNavLink({ to: '/first-time-voter-guide', label: 'Student Voter Registration and Electoral Literacy Guide for First-Time Voters', activeTarget: '/first-time-voter-guide' })}

              {renderNavLink({ to: '/aadhaar-update', label: 'Student Aadhaar Update Appointment and Document Checklist', activeTarget: '/aadhaar-update' })}

              {renderNavLink({ to: '/student-community-certificate-guide', label: 'Student Community Certificate Guide', icon: GraduationCap })}

              {renderNavLink({ to: '/student-domicile-residence-guide', label: 'Student Domicile & Residence Guide', icon: GraduationCap })}

              {renderNavLink({ to: '/student-transport-concession-assistant', label: 'Student Transport Concession Assistant', icon: GraduationCap })}

              {renderNavLink({ to: '/campus-harassment-reporting-guide', activeTarget: '/campus-harassment-reporting-guide', label: 'Campus Harassment Reporting Guide', icon: ShieldAlert })}

              {renderNavLink({ to: '/coaching-edtech-complaint-guide', activeTarget: '/coaching-edtech-complaint-guide', label: 'Coaching and Ed-Tech Consumer Complaint Guide', icon: GraduationCap })}

              {renderNavLink({ to: '/internship-offer-verification', activeTarget: '/internship-offer-verification', label: 'Internship Offer Verification', icon: GraduationCap })}

              {renderNavLink({ to: '/internship-stipend-navigator', activeTarget: '/internship-stipend-navigator', label: 'Internship Stipend Delay Navigator', icon: GraduationCap })}

              {renderNavLink({ to: '/internship-work-hours-safety', activeTarget: '/internship-work-hours-safety', label: 'Internship Work-Hours, Leave and Safety Guide', icon: GraduationCap })}

              {renderNavLink({ to: '/internship-certificate-resolution', activeTarget: '/internship-certificate-resolution', label: 'Internship Certificate Resolution', icon: GraduationCap })}

              {renderNavLink({
                to: '/internship-agreement-bond',
                activeTarget: '/internship-agreement-bond',
                label: 'Internship Agreement and Unfair Bond Clause Explainer',
                icon: GraduationCap,
              })}
              {renderNavLink({
                to: '/public-street-tree-hazard-reporting',
                activeTarget: '/public-street-tree-hazard-reporting',
                label: 'Public Street Tree Hazard Reporting',
                icon: BookOpen,
              })}

              {renderNavLink({ to: '/hostel-deposit-mess-billing', label: 'Student Hostel Deposit Refund and Mess Billing Complaint Guide', activeTarget: '/hostel-deposit-mess-billing' })}
              {renderNavLink({ to: '/bus-stop-accessibility', label: 'Student Bus Stop and Last-Mile Accessibility Reporting Tool', activeTarget: '/bus-stop-accessibility' })}
              {renderNavLink({ to: '/disability-udid-navigator', label: 'Student Disability Certificate and UDID Access Navigator', activeTarget: '/disability-udid-navigator' })}

              {renderNavLink({ to: '/campus-harassment-options', label: 'Student Sexual Harassment at Higher-Education Institution Reporting Guide', activeTarget: '/campus-harassment-options' })}
              {renderNavLink({ to: '/anti-ragging-support', label: 'Student Anti-Ragging Complaint and Support Route Finder', activeTarget: '/anti-ragging-support' })}
              {renderNavLink({
                to: '/university-grievance-ombudsperson',
                activeTarget: '/university-grievance-ombudsperson',
                label: 'University Student Grievance & Ombudsperson Tracker',
                icon: GraduationCap,
              })}
              {renderNavLink({
                to: '/degree-certificate-tracker',
                activeTarget: '/degree-certificate-tracker',
                label: 'Degree Certificate Dispatch & Duplicate Tracker',
                icon: GraduationCap,
              })}
              {renderNavLink({ to: '/abc-credit-transfer', label: 'Student Academic Bank of Credits (ABC) Account and Credit Transfer Guide', activeTarget: '/abc-credit-transfer' })}
              {renderNavLink({ to: '/student-record-mismatch', label: 'Student Name and Date-of-Birth Record Mismatch Resolution Guide', activeTarget: '/student-record-mismatch' })}

              {renderNavLink({ to: '/internship-hours-safety', label: 'Internship Work-Hours, Leave and Safety Concern Guide', activeTarget: '/internship-hours-safety' })}
              {renderNavLink({ to: '/internship-stipend-delay', label: 'Internship Stipend Delay and Non-Payment Rights Navigator', activeTarget: '/internship-stipend-delay' })}

              {renderNavLink({ to: '/internship-agreement-review', label: 'Internship Agreement and Unfair Bond Clause Explainer', activeTarget: '/internship-agreement-review' })}

              {renderNavLink({ to: '/mess-food-safety', label: 'Student Mess Food Safety and Hygiene Complaint Route', activeTarget: '/mess-food-safety' })}
              {renderNavLink({ to: '/government-hostel-admission', label: 'Student Government Hostel Admission and Waiting-List Process Guide', activeTarget: '/government-hostel-admission' })}

              {renderNavLink({ to: '/wildlife-rescue-routing', label: 'Wildlife Rescue & Forest Department Routing', activeTarget: '/wildlife-rescue-routing' })}
              {renderNavLink({ to: '/patient-medical-record-request', label: 'Patient Medical Record Copy Request Guide', activeTarget: '/patient-medical-record-request' })}
              {renderNavLink({ to: '/hospital-grievance-escalation', label: 'Public Hospital Grievance & Escalation Guide', activeTarget: '/hospital-grievance-escalation' })}
              {renderNavLink({ to: '/blood-bank-licence-directory', label: 'Blood Bank Licence & Availability Sources', activeTarget: '/blood-bank-licence-directory' })}
              {renderNavLink({ to: '/electricity-connection-navigator', label: 'Electricity Connection, Load & Name Transfer Navigator', activeTarget: '/electricity-connection-navigator' })}
              {renderNavLink({ to: '/plastic-producer-responsibility', label: 'Plastic Waste Producer Responsibility Explainer', activeTarget: '/plastic-producer-responsibility' })}
              {renderNavLink({ to: '/rooftop-solar-net-metering', label: 'Rooftop Solar Net-Metering Application Guide', activeTarget: '/rooftop-solar-net-metering' })}
              {renderNavLink({ to: '/lpg-connection-transfer-surrender', label: 'LPG Connection Transfer & Surrender Guide', activeTarget: '/lpg-connection-transfer-surrender' })}
              {renderNavLink({ to: '/public-bus-pass-comparison', label: 'Public Bus Pass Eligibility & Renewal Comparison', activeTarget: '/public-bus-pass-comparison' })}
              {renderNavLink({ to: '/railway-divyangjan-assistance', label: 'Railway Divyangjan Assistance & Station Accessibility Guide', activeTarget: '/railway-divyangjan-assistance' })}
              {renderNavLink({ to: '/public-ferry-disruption-board', label: 'Public Ferry & Inland Water Transport Disruption Board', activeTarget: '/public-ferry-disruption-board' })}
              {renderNavLink({ to: '/e-waste-collection-locator', label: 'E-Waste Collection & Take-Back Locator', activeTarget: '/e-waste-collection-locator' })}
              {renderNavLink({ to: '/biomedical-waste-authorisation', label: 'Biomedical Waste Facility Authorisation Guide', activeTarget: '/biomedical-waste-authorisation' })}
              {renderNavLink({ to: '/noise-permission-information', label: 'Noise Permission & Public Notice Viewer', activeTarget: '/noise-permission-information' })}
              {renderNavLink({ to: '/construction-dust-complaint-guide', label: 'Construction Dust Complaint Evidence Guide', activeTarget: '/construction-dust-complaint-guide' })}
              {renderNavLink({ to: '/public-health-facility-board', label: 'Public Health Facility Service & Referral Board', activeTarget: '/public-health-facility-board' })}
              {renderNavLink({ to: '/animal-birth-control-schedule', label: 'Animal Birth Control Schedule & Coverage', activeTarget: '/animal-birth-control-schedule' })}
              {renderNavLink({ to: '/clinical-establishment-lookup', label: 'Clinical Establishment Registration Lookup Guide', activeTarget: '/clinical-establishment-lookup' })}
              {renderNavLink({ to: '/public-tree-permission-guide', label: 'Public Tree Pruning & Felling Permission Guide', activeTarget: '/public-tree-permission-guide' })}
              {renderNavLink({ to: '/municipal-desilting-schedule', label: 'Municipal Drain Desilting Schedule', activeTarget: '/municipal-desilting-schedule' })}
              {renderNavLink({ to: '/public-toilet-feedback', label: 'Public Toilet Condition & Feedback', activeTarget: '/public-toilet-feedback' })}
              {renderNavLink({ to: '/sewer-septic-service-guide', label: 'Sewer Connection & Septic Service Guide', activeTarget: '/sewer-septic-service-guide' })}
              {renderNavLink({ to: '/municipal-water-connection-guide', label: 'Municipal Water Connection & Meter Guide', activeTarget: '/municipal-water-connection-guide' })}
              {renderNavLink({ to: '/electricity-meter-testing-dispute', label: 'Electricity Meter Testing & Billing Dispute Guide', activeTarget: '/electricity-meter-testing-dispute' })}
              {renderNavLink({ to: '/public-library-access', label: 'Student Public Library Membership and Digital Resource Access Guide', activeTarget: '/public-library-access' })}
              {renderNavLink({ to: '/municipal-stormwater-reporting', label: 'Stormwater Drain Blockage Reporting Guide', activeTarget: '/municipal-stormwater-reporting' })}
              {renderNavLink({ to: '/placement-fee-fraud', label: 'Student Recruitment Drive Fee and Placement Fraud Awareness', activeTarget: '/placement-fee-fraud' })}
              {renderNavLink({ to: '/placement-cell-standards', label: 'Student Placement Cell Service Standards and Complaint Route', activeTarget: '/placement-cell-standards' })}
              {renderNavLink({ to: '/campus-electricity-complaint', label: 'Student Campus Electricity and Power-Outage Service Complaint Guide', activeTarget: '/campus-electricity-complaint' })}
              {renderNavLink({ to: '/campus-water-sanitation', label: 'Student Campus Drinking Water and Sanitation Complaint Tracker', activeTarget: '/campus-water-sanitation' })}

              {renderNavLink({
                to: '/heatwave-shelter-directory',
                label: 'Heatwave & Cold-Wave Shelter Directory',
                icon: FileText,
              })}
              {renderNavLink({
                to: '/rti-fee-payment-receipt-troubleshooter',
                activeTarget: '/rti-fee-payment-receipt-troubleshooter',
                label: 'Rti Fee Payment Receipt Troubleshooter',
                icon: BookOpen,
              })}
              {renderNavLink({
                to: '/public-crematorium-booking',
                label: 'Public Crematorium & Burial Ground Booking',
                icon: FileText,
              })}
              {renderNavLink({
                to: '/birth-registration-correction',
                label: 'Birth Registration Correction Guide',
                icon: FileText,
              })}
              {renderNavLink({
                to: '/government-document-download-signature-verification',
                activeTarget: '/government-document-download-signature-verification',
                label: 'Government Document Download Signature Verification',
                icon: BookOpen,
              })}
              {renderNavLink({
                to: '/disaster-relief-compensation',
                label: 'Disaster Relief Compensation Guide',
                icon: FileText,
              })}
              {renderNavLink({
                to: '/fire-noc-renewal',
                label: 'Fire NOC Renewal & Inspection Guide',
                icon: FileText,
              })}
              {renderNavLink({
                to: '/community-facility-booking',
                label: 'Public Park & Community Facility Booking',
                icon: FileText,
              })}
              {renderNavLink({
                to: '/public-toilet-accessibility-audit',
                label: 'Public Toilet Accessibility Audit Reporter',
                icon: FileText,
              })}
              {renderNavLink({
                to: '/septic-worker-safety',
                label: 'Septic Tank Worker Safety & Provider Verification',
                icon: FileText,
              })}
              {renderNavLink({
                to: '/water-bill-arrears-rebate',
                label: 'Municipal Water Bill Arrears & Rebate Guide',
                icon: FileText,
              })}
              {renderNavLink({
                to: '/public-service-portal-accessibility-feedback',
                activeTarget: '/public-service-portal-accessibility-feedback',
                label: 'Public Service Portal Accessibility Feedback',
                icon: BookOpen,
              })}
              {renderNavLink({
                to: '/land-map-discrepancy',
                label: 'Digitised Land Map Boundary Discrepancy Reporting',
                icon: FileText,
              })}
              {renderNavLink({
                to: '/land-mutation-followup',
                label: 'Land Record Mutation Application & Status Follow-up',
                icon: FileText,
              })}
              {renderNavLink({
                to: '/occupancy-completion-certificate',
                label: 'Occupancy & Completion Certificate Navigator',
                icon: FileText,
              })}
              {renderNavLink({
                to: '/building-plan-approval',
                label: 'Municipal Building Plan Approval Status Guide',
                icon: FileText,
              })}
              {renderNavLink({
                to: '/property-tax-objection',
                label: 'Municipal Property Tax Assessment Objection',
                icon: FileText,
              })}
              {renderNavLink({
                to: '/vendor-digital-payment-grievance',
                label: 'Street Vendor Digital Payment Grievance',
                icon: FileText,
              })}
              {renderNavLink({
                to: '/multilingual-government-form-glossary',
                activeTarget: '/multilingual-government-form-glossary',
                label: 'Multilingual Government Form Glossary',
                icon: BookOpen,
              })}
              {renderNavLink({
                to: '/migrant-worker-continuity',
                label: 'Migrant Worker Inter-State Document & Benefit Continuity',
                icon: FileText,
              })}
              {renderNavLink({
                to: '/domestic-worker-welfare',
                label: 'Domestic Worker Welfare & Complaint Authority Finder',
                icon: FileText,
              })}
              {renderNavLink({
                to: '/street-vendor-certificate',
                label: 'Street Vendor Certificate of Vending Process',
                icon: FileText,
              })}
              {renderNavLink({
                to: '/gig-worker-security',
                label: 'Gig & Platform Worker Social-Security Directory',
                icon: FileText,
              })}
              {renderNavLink({
                to: '/eshram-profile-correction',
                label: 'e-Shram Profile Correction & Service Handoff',
                icon: FileText,
              })}
              {renderNavLink({
                to: '/construction-worker-welfare',
                label: 'Construction Worker Welfare Board Renewal',
                icon: FileText,
              })}
              {renderNavLink({
                to: '/official-scheme-notice-archive',
                activeTarget: '/official-scheme-notice-archive',
                label: 'Official Scheme Notice Archive',
                icon: BookOpen,
              })}
              {renderNavLink({
                to: '/ration-portability-troubleshooter',
                label: 'One Nation One Ration Card Portability Troubleshooter',
                icon: FileText,
              })}
              {renderNavLink({
                to: '/ration-household-correction',
                label: 'Ration Card Household Member Correction Workflow',
                icon: FileText,
              })}
              {renderNavLink({
                to: '/pds-inspection-disclosure',
                label: 'Public Distribution Shop Inspection & Stock Disclosure',
                icon: FileText,
              })}
              {renderNavLink({
                to: '/international-support',
                activeTarget: '/international-support',
                label: 'International Support Navigator',
                icon: Globe2,
              })}
              {renderNavLink({ to: '/nsoc26-guides', activeTarget: '/nsoc26-guides', label: 'Guide', icon: BookOpen })}

              {EXPLORE_LINKS.map((item) =>
                renderNavLink({
                  to: item.to,
                  activeTarget: item.activeTarget,
                  label: item.labelKey ? t(item.labelKey, item.fallback) : item.label,
                  icon: item.icon,
                })
              )}
            </div>

            {user && (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.25rem',
                  paddingTop: '0.85rem',
                  borderTop: '1px solid var(--border-main)',
                }}
              >
                <p
                  style={{
                    fontSize: '0.75rem',
                    fontWeight: '700',
                    color: 'var(--text-tertiary)',
                    textTransform: 'uppercase',
                    letterSpacing: '0.06em',
                    margin: '0 0 0.4rem',
                    padding: '0 0.85rem',
                  }}
                >
                  My Account
                </p>

                {renderNavLink({ to: '/vault', label: t('nav.vault', 'Document Vault'), icon: Shield })}
                {renderNavLink({ to: '/saved', label: t('nav.saved', 'Saved Guides'), icon: Bookmark })}
                {renderNavLink({ to: '/change-feed', label: t('nav.changeFeed', 'Change Feed'), icon: ShieldAlert })}
                {renderNavLink({ to: '/citizen-drafts', label: 'Drafts & Offline Sync', icon: FileText })}
                {renderNavLink({ to: '/tenants', label: 'Authority Workspaces', icon: Building2 })}
                {renderNavLink({ to: '/profile', label: t('nav.profile', 'My Profile'), icon: UserCircle })}

                {can('users.read', user) &&
                  renderNavLink({
                    to: '/admin',
                    label: t('nav.admin', 'Admin Portal'),
                    icon: Settings,
                    admin: true,
                    className: 'nav-drawer-link--admin',
                  })}
              </div>
            )}

            {!user ? (
              <Link
                to="/login"
                onClick={() => setIsOpen(false)}
                className="btn btn-primary nav-drawer-link"
                aria-current={isNavActive('/login') ? 'page' : undefined}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.5rem',
                  padding: '0.8rem 1rem',
                  fontSize: '0.95rem',
                  fontWeight: '700',
                  borderRadius: '0.65rem',
                  textDecoration: 'none',
                  width: '100%',
                  background: 'var(--text-primary)',
                  color: 'var(--bg-main)',
                }}
              >
                <User size={18} />
                {t('nav.signIn', 'Sign In')}
              </Link>
            ) : (
              <button
                type="button"
                onClick={handleLogout}
                disabled={isLoggingOut}
                style={{
                  fontSize: '0.95rem',
                  fontWeight: '700',
                  color: 'var(--error)',
                  background: 'rgba(239, 68, 68, 0.08)',
                  border: '1px solid rgba(239, 68, 68, 0.2)',
                  borderRadius: '0.65rem',
                  padding: '0.8rem 1rem',
                  cursor: isLoggingOut ? 'wait' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.5rem',
                  width: '100%',
                  opacity: isLoggingOut ? 0.6 : 1,
                }}
              >
                <LogOut size={18} />
                {isLoggingOut ? 'Signing Out...' : t('nav.signOut', 'Sign Out')}
              </button>
            )}

            <div
              style={{
                textAlign: 'center',
                paddingTop: '0.5rem',
                borderTop: '1px solid var(--border-main)',
              }}
            >
              <p
                style={{
                  fontSize: '0.72rem',
                  color: 'var(--text-tertiary)',
                  margin: 0,
                }}
              >
                {t('nav.footer', 'Civic Help Setu • Your Digital Civic Companion')}
              </p>
            </div>
          </div>
        </>
      )}

      {showOfflineModal && (
        <OfflineCacheStatusModal
          isOpen={showOfflineModal}
          onClose={() => setShowOfflineModal(false)}
        />
      )}

      {showSosModal && (
        <EmergencyHelplineModal
          isOpen={showSosModal}
          onClose={() => setShowSosModal(false)}
        />
      )}

      {showVoiceNavModal && (
        <MultilingualVoiceNavigationModal
          isOpen={showVoiceNavModal}
          onClose={() => setShowVoiceNavModal(false)}
        />
      )}
    </nav>
  );
};

export default Navbar;