import { v4 as uuidv4 } from 'uuid';

export interface STIXIdentity {
  type: 'identity';
  spec_version: '2.1';
  id: string;
  created: string;
  modified: string;
  name: string;
  identity_class: string;
}

export interface STIXIndicator {
  type: 'indicator';
  spec_version: '2.1';
  id: string;
  created: string;
  modified: string;
  name: string;
  description?: string;
  pattern: string;
  pattern_type: 'stix';
  valid_from: string;
  labels?: string[];
  confidence?: number;
  created_by_ref?: string;
}

export interface STIXObservedData {
  type: 'observed-data';
  spec_version: '2.1';
  id: string;
  created: string;
  modified: string;
  first_observed: string;
  last_observed: string;
  number_observed: number;
  objects: Record<string, any>;
  created_by_ref?: string;
}

export interface STIXRelationship {
  type: 'relationship';
  spec_version: '2.1';
  id: string;
  created: string;
  modified: string;
  relationship_type: string;
  source_ref: string;
  target_ref: string;
  created_by_ref?: string;
}

export interface STIXBundle {
  type: 'bundle';
  id: string;
  objects: Array<STIXIdentity | STIXIndicator | STIXObservedData | STIXRelationship>;
}

export class STIXGenerator {
  private organizationIdentity: STIXIdentity;

  constructor(organizationName: string = 'Capco ThreatDefend Demo') {
    const now = new Date().toISOString();
    this.organizationIdentity = {
      type: 'identity',
      spec_version: '2.1',
      id: `identity--${uuidv4()}`,
      created: now,
      modified: now,
      name: organizationName,
      identity_class: 'organization',
    };
  }

  generateBundle(artefacts: any[], caseInfo?: any): STIXBundle {
    const objects: Array<STIXIdentity | STIXIndicator | STIXObservedData | STIXRelationship> = [
      this.organizationIdentity,
    ];

    for (const artefact of artefacts) {
      // Only include verified artefacts
      if (artefact.verificationState !== 'VERIFIED') {
        continue;
      }

      // Create indicator
      const indicator = this.createIndicator(artefact);
      objects.push(indicator);

      // Create observed data
      const observedData = this.createObservedData(artefact);
      objects.push(observedData);

      // Create relationship between indicator and observed data
      const relationship = this.createRelationship(
        indicator.id,
        observedData.id,
        'based-on'
      );
      objects.push(relationship);
    }

    return {
      type: 'bundle',
      id: `bundle--${uuidv4()}`,
      objects,
    };
  }

  private createIndicator(artefact: any): STIXIndicator {
    const now = new Date().toISOString();
    const pattern = this.generatePattern(artefact);

    return {
      type: 'indicator',
      spec_version: '2.1',
      id: `indicator--${uuidv4()}`,
      created: now,
      modified: now,
      name: `${artefact.type} - ${artefact.value}`,
      description: `Extracted from bank impersonation case ${artefact.case?.caseNumber || 'unknown'}`,
      pattern,
      pattern_type: 'stix',
      valid_from: artefact.extractedAt || now,
      labels: ['bank-impersonation', 'fraud', artefact.type.toLowerCase()],
      confidence: Math.round(artefact.confidence * 100),
      created_by_ref: this.organizationIdentity.id,
    };
  }

  private createObservedData(artefact: any): STIXObservedData {
    const now = new Date().toISOString();
    const objects = this.generateObservedDataObjects(artefact);

    return {
      type: 'observed-data',
      spec_version: '2.1',
      id: `observed-data--${uuidv4()}`,
      created: now,
      modified: now,
      first_observed: artefact.firstSeen || artefact.extractedAt || now,
      last_observed: artefact.lastSeen || artefact.extractedAt || now,
      number_observed: artefact.occurrenceCount || 1,
      objects,
      created_by_ref: this.organizationIdentity.id,
    };
  }

  private generatePattern(artefact: any): string {
    const type = artefact.type.toLowerCase();
    const value = artefact.value.replace(/'/g, "\\'");

    switch (type) {
      case 'account':
        return `[bank-account:account_number = '${value}']`;

      case 'wallet':
        return `[cryptocurrency-wallet:address = '${value}']`;

      case 'url':
        return `[url:value = '${value}']`;

      case 'email':
        return `[email-addr:value = '${value}']`;

      case 'phone':
        return `[phone-number:value = '${value}']`;

      case 'handle':
        return `[user-account:account_login = '${value}']`;

      default:
        return `[x-custom-artefact:value = '${value}' AND x-custom-artefact:type = '${type}']`;
    }
  }

  private generateObservedDataObjects(artefact: any): Record<string, any> {
    const type = artefact.type.toLowerCase();
    const value = artefact.value;

    switch (type) {
      case 'url':
        return {
          '0': {
            type: 'url',
            value: value,
          },
        };

      case 'email':
        return {
          '0': {
            type: 'email-addr',
            value: value,
          },
        };

      case 'account':
        return {
          '0': {
            type: 'bank-account',
            account_number: value,
          },
        };

      case 'wallet':
        return {
          '0': {
            type: 'cryptocurrency-wallet',
            address: value,
          },
        };

      default:
        return {
          '0': {
            type: 'x-custom-artefact',
            artefact_type: type,
            value: value,
          },
        };
    }
  }

  private createRelationship(
    sourceRef: string,
    targetRef: string,
    relationshipType: string
  ): STIXRelationship {
    const now = new Date().toISOString();

    return {
      type: 'relationship',
      spec_version: '2.1',
      id: `relationship--${uuidv4()}`,
      created: now,
      modified: now,
      relationship_type: relationshipType,
      source_ref: sourceRef,
      target_ref: targetRef,
      created_by_ref: this.organizationIdentity.id,
    };
  }

  validateBundle(bundle: STIXBundle): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    if (bundle.type !== 'bundle') {
      errors.push('Bundle type must be "bundle"');
    }

    if (!bundle.id || !bundle.id.startsWith('bundle--')) {
      errors.push('Bundle must have valid ID starting with "bundle--"');
    }

    if (!Array.isArray(bundle.objects) || bundle.objects.length === 0) {
      errors.push('Bundle must contain at least one object');
    }

    // Validate each object
    for (const obj of bundle.objects) {
      if (obj.spec_version !== '2.1') {
        errors.push(`Object ${obj.id} has invalid spec_version (must be "2.1")`);
      }

      if (!obj.id || !obj.type) {
        errors.push('Object missing required id or type field');
      }

      if (!obj.created || !obj.modified) {
        errors.push(`Object ${obj.id} missing required created/modified timestamps`);
      }
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }
}

export const stixGenerator = new STIXGenerator();
