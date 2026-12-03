export type SourceType = 'URL' | 'SMS' | 'SCREENSHOT' | 'CUSTOMER_SERVICE_HANDLE' | 'APP_PACKAGE';
export type BrandType = 'WEBSITE' | 'SMS' | 'APP' | 'CUSTOMER_SERVICE';
export type CaseStatus = 'OPEN' | 'IN_PROGRESS' | 'AWAITING_REVIEW' | 'COMPLETED' | 'CLOSED';

export interface Case {
  id: string;
  caseNumber: string;
  sourceType: SourceType;
  sourceChannel: string;
  submitterRole: string;
  originalArtifact: string;
  originalHash: string;
  detectedAt: string;
  brandType: BrandType;
  targetBank: string;
  status: CaseStatus;
  createdAt: string;
  updatedAt: string;
  createdBy: {
    id: string;
    username: string;
    email: string;
    role: string;
  };
  _count?: {
    missions: number;
    artefacts: number;
  };
}

export interface CreateCaseRequest {
  sourceType: SourceType;
  sourceChannel: string;
  submitterRole: string;
  originalArtifact: string;
  detectedAt: string;
  brandType: BrandType;
  targetBank: string;
}
