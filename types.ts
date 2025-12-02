

export type NodeType = 'file' | 'folder';

export interface FileSystemItem {
  id: string;
  name: string;
  type: NodeType;
  parentId: string;
  data?: any; // Only for files
  source?: string; // String representation for the modal
  isValid?: boolean;
  history?: any[];
  historyIndex?: number;
  lastModified?: number; // Timestamp for human-centered context
  rank?: number; // For manual ordering
}

export interface FileSystemState {
  [id: string]: FileSystemItem;
}

export interface ToastMessage {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info' | 'warning';
}

export type JsonValueType = string | number | boolean | null;

export type VariantRegistry = Record<string, JsonValueType[]>;

export interface UpdateEvent {
  key: string;
  path: string;
  sync: boolean;
  timestamp: number;
}

export const INITIAL_PAYLOAD = {
  "Product": "API-RBAZKMA123",
  "ProductType": "ZKMA",
  "ProductOldID": "",
  "ProductGroup": "MM0000003",
  "BaseUnit": "KG",
  "ItemCategoryGroup": "0002",
  "VarblPurOrdUnitIsActive": "",
  "ProductIsConfigurable": true,
  "IndustrySector": "M",
  "to_Description": [
      { "Product": "API-RBAZKMA123", "Language": "FR", "ProductDescription": "ART_API-RBAZKMA123_Short" },
      { "Product": "API-RBAZKMA123", "Language": "EN", "ProductDescription": "ART_API-RBAZKMA123_Short" }
  ],
  "to_ProductBasicText": [
      { "Product": "API-RBAZKMA123", "Language": "FR", "LongText": "Description Packaging FR Texte Long 132 car. par ligne" },
      { "Product": "API-RBAZKMA123", "Language": "EN", "LongText": "Description Packaging EN Texte Long 132 car. par ligne" }
  ],
  "to_ProductInspectionText": [
      { "Product": "API-RBAZKMA123", "Language": "FR", "LongText": "Description Packaging FR Texte Long 80 car. par ligne" },
      { "Product": "API-RBAZKMA123", "Language": "EN", "LongText": "Description EN Packaging Texte Long 80 car. par ligne" }
  ],
  "to_ProductSalesTax": [
      { "Product": "API-RBAZKMA123", "Country": "FR", "TaxCategory": "MWST", "TaxClassification": "1" },
      { "Product": "API-RBAZKMA123", "Country": "FR", "TaxCategory": "LCFR", "TaxClassification": "A" }
  ],
  "to_ProductPurchaseText": [
      { "Product": "API-RBAZKMA123", "Language": "FR", "LongText": "Description Packaging FR Texte Long 80 car. par ligne" },
      { "Product": "API-RBAZKMA123", "Language": "EN", "LongText": "Description EN Packaging Texte Long 80 car. par ligne" }
  ]
};