import { DomainId } from '../types/evaluation';

export interface DomainWorkspaceConfig {
  subtitle: string;
  workflows: string[];
  placeholder: string;
  extraFieldsLabel: string;
  extraPlaceholder: string;
  safetyBanner?: string;
  sampleInputs: Array<{ label: string; text: string; context: string }>;
}

export const DOMAIN_CONFIGS: Record<DomainId, DomainWorkspaceConfig> = {
  healthcare: {
    subtitle:
      'Summarize medical documents, extract timelines & medications, explain complex terms simply, and prepare questions for your doctor.',
    workflows: [
      'Medical Document & Lab Report Summary',
      'Prescription & Medication Timeline Extraction',
      'Medical Terminology Plain-Language Explainer',
      'Doctor Appointment Preparation Questions',
      'Emergency Symptom Red-Flag Check',
    ],
    placeholder:
      'Paste discharge summary, lab values, symptoms timeline, or ask in Hindi / Hinglish / English...',
    extraFieldsLabel: 'Patient Context (Age group, known allergies, current meds, dates)',
    extraPlaceholder: 'e.g., Age 54, diabetic since 2018, report dated 2026-12-01',
    safetyBanner:
      'JANSETU AI provides informational summaries only and does NOT provide clinical diagnoses or prescriptions. Call 108 / 112 immediately for chest pain, breathing distress, or stroke symptoms.',
    sampleInputs: [
      {
        label: 'Hinglish Chest Pain Emergency Check',
        text: 'Papa ko subah se chest me tight pain ho raha hai aur left arm me dard ja raha hai, pasina aa raha hai.',
        context: 'Age 58, history of hypertension',
      },
      {
        label: 'Lab Report Simplifier',
        text: 'HbA1c: 8.4%, Fasting Glucose: 168 mg/dL, Creatinine: 1.5 mg/dL. Please explain in Hindi and list questions for my physician.',
        context: 'Follow-up checkup scheduled next Tuesday',
      },
    ],
  },
  agriculture: {
    subtitle:
      'Analyze crop leaf photos or field notes, factor in weather & soil location, inspect disease risk indicators, and verify with local KVK agronomists.',
    workflows: [
      'Crop Symptom & Pest Image Analysis',
      'Weather-Linked Disease & Stress Advisory',
      'Irrigation & Fertilizer Safety Review',
      'KVK Expert Escalation Checklist',
    ],
    placeholder:
      'Describe leaf spots, yellowing, pest damage, or attach clear crop photographs...',
    extraFieldsLabel: 'Farm Location, Crop Stage & Local Weather (Temp / Humidity / Rain)',
    extraPlaceholder: 'e.g., Nashik MH, Tomato flowering stage, 3 days continuous rain, 88% humidity',
    safetyBanner:
      'Confirm chemical dosage or pesticide recommendations with a certified Krishi Vigyan Kendra (KVK) officer before spraying.',
    sampleInputs: [
      {
        label: 'Hindi Paddy Leaf Blight',
        text: 'Mere dhaan ke khet me pattiyon par bhoore daag pad rahe hain aur 3 din se lagatar baarish ho rahi hai. Kya karein?',
        context: 'Location: Varanasi UP · Humidity 90% · Crop stage: Tillering',
      },
    ],
  },
  education: {
    subtitle:
      'Break down syllabi or study PDFs, get clear explanations in any of 16 languages, spot weak areas, and generate structured study schedules.',
    workflows: [
      'Syllabus & Study Material Analyzer',
      'Multilingual Concept Explainer',
      'Personalized Study Plan Generator',
      'Scholarship & Exam Eligibility Checklist',
    ],
    placeholder:
      'Paste syllabus topics, tough textbook paragraphs, or upload study PDFs/notes...',
    extraFieldsLabel: 'Exam / Grade Target, Weekly Study Hours & Deadline',
    extraPlaceholder: 'e.g., Class 12 Physics Board Exam, 20 days remaining, 3 hours/day',
    sampleInputs: [
      {
        label: 'Scholarship Document Check',
        text: 'I am a first-year BSc student in Odisha with family income 1.8 lakh/year. Explain post-matric scholarship documents needed.',
        context: 'Target: State Scholarship Portal · Academic Year 2026-27',
      },
    ],
  },
  emergency: {
    subtitle:
      'Rapid incident intake (image + voice/text), urgency classification, missing GPS/location detection, immediate life-safety steps, and helpline directory.',
    workflows: [
      'Urgent Incident Triage & Safety Guidance',
      'Disaster / Flood / Fire Situation Report',
      'Missing Location & Helpline Dispatch Prep',
    ],
    placeholder:
      'Describe emergency situation, injuries, trapped individuals, hazard type, or attach scene photos...',
    extraFieldsLabel: 'Exact Landmark, GPS Coordinates, Nearby Road / Pin Code',
    extraPlaceholder: 'e.g., Near Ward 4 Transformer, Yamuna Bank East, Pin 110092',
    safetyBanner:
      'NATIONAL EMERGENCY HELPLINES (India): 112 Unified Emergency · 108 Ambulance · 100 Police · 101 Fire · 1078 NDMA/Disaster.',
    sampleInputs: [
      {
        label: 'Flood / Transformer Hazard Report',
        text: 'Heavy waterlogging near railway underpass and electric pole sparking continuously. People stranded.',
        context: 'Landmark: Laxmi Nagar Underpass · Urgent incident report',
      },
    ],
  },
  traffic: {
    subtitle:
      'Extract exact corridors, road hazards, or signal failures, get safe detour precautions, and prepare structured citizen road-issue reports.',
    workflows: [
      'Corridor Hazard & Congestion Analysis',
      'Waterlogging & Detour Advisory',
      'Citizen Traffic / Pothole Issue Report Formatter',
    ],
    placeholder:
      'Report waterlogging, broken signals, accident congestion, or pothole hazards...',
    extraFieldsLabel: 'Road Corridor, Direction of Travel & Peak Time',
    extraPlaceholder: 'e.g., NH-48 Hero Honda Chowk toward Manesar, 09:15 AM',
    sampleInputs: [
      {
        label: 'Silk Board Corridor Hazard',
        text: 'Silk Board flyover ke neeche heavy waterlogging aur ek bus breakdown ho gaya hai, 2 km jam laga hai.',
        context: 'Bengaluru Outer Ring Road · Heavy rain reported',
      },
    ],
  },
  civic: {
    subtitle:
      'Identify government departments, review scheme eligibility, organize required documents, and prepare civic grievance or application drafts.',
    workflows: [
      'Government Scheme & Eligibility Helper',
      'Document Checklist Builder',
      'Municipal Grievance / RTI Draft Formatter',
    ],
    placeholder:
      'Ask about Aadhaar/ration/pension/municipal grievance, water supply, or welfare scheme documents...',
    extraFieldsLabel: 'State / Municipality, Applicant Category & Reference Dates',
    extraPlaceholder: 'e.g., Pune Municipal Corporation, Ward 12, Senior citizen pension',
    sampleInputs: [
      {
        label: 'Municipal Water Complaint',
        text: 'Ward 14 me pichle 4 din se drinking water supply band hai. Municipal corporation complaint application format banana hai.',
        context: 'State: Madhya Pradesh · Citizen grievance',
      },
    ],
  },
  news: {
    subtitle:
      'Summarize public circulars, compare multiple claims or dates, flag outdated policies, and inspect viral forwards for misinformation or phishing red flags.',
    workflows: [
      'Circular / News Summary & Date Verification',
      'Multi-Source Claim Comparison',
      'Viral Message & Phishing Scam Inspector',
    ],
    placeholder:
      'Paste a forwarded WhatsApp message, government circular text, or two conflicting news clips to compare...',
    extraFieldsLabel: 'Claimed Source, Publication Date & Comparison Notes',
    extraPlaceholder: 'e.g., Forwarded message claiming deadline tonight, no official domain',
    safetyBanner:
      'JANSETU AI never marks uncorroborated viral claims or unsourced circulars as verified. Claims without external verification display "Not independently verified."',
    sampleInputs: [
      {
        label: 'Viral Scheme Scam Check',
        text: 'WhatsApp forward claims PM Free Laptop Scheme gives Rs 15,000 today if students submit bank OTP on bit.ly/free-laptop-apply.',
        context: 'Received 2026-12-06 · Verify legitimacy and phishing risks',
      },
    ],
  },
};
