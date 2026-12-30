export type DigitalBookSku = string;
export interface DigitalBookSample {
    id: string;
    labelEn: string;
    labelHi: string;
    url: string;
    pageCount?: number;
}
export interface DigitalBookPreviewImage {
    url: string;
    labelEn?: string;
    labelHi?: string;
}
export interface DigitalBookEdition {
    id: string;
    sku: DigitalBookSku;
    slug: string;
    examId: string;
    productGroupId: string;
    language: 'en' | 'hi' | string;
    editionCode: string;
    editionYear: number;
    format: 'digital_pdf';
    mrpPaise: number;
    pricePaise: number;
    isFree?: boolean;
    titleEn: string;
    titleHi: string;
    subtitleEn: string;
    subtitleHi: string;
    editionLabelEn: string;
    editionLabelHi: string;
    highlightsEn: string[];
    highlightsHi: string[];
    coverImagePath: string;
    samplePdfUrl: string;
    samplePdfUrls?: DigitalBookSample[];
    previewImages?: DigitalBookPreviewImage[];
    pdfFilename: string;
    pdfVersion?: number;
    pageCount: number;
    isFeatured?: boolean;
    isNew?: boolean;
    isPublished?: boolean;
    archived?: boolean;
    publishAt?: string | null;
    unpublishAt?: string | null;
    sortOrder?: number;
    contentVersion?: number;
    updatedAt?: string;
}
export interface DigitalBookBundle {
    id: string;
    slug: string;
    titleEn: string;
    titleHi: string;
    descriptionEn?: string;
    descriptionHi?: string;
    skus: DigitalBookSku[];
    bundlePricePaise: number;
    mrpPaise: number;
    enabled: boolean;
    startAt?: string | null;
    endAt?: string | null;
}
export interface DigitalBooksCatalogStore {
    schemaVersion: number;
    version: number;
    updatedAt: string;
    editions: DigitalBookEdition[];
    bundles: DigitalBookBundle[];
}
export interface DigitalBookOrder {
    id: string;
    skus: DigitalBookSku[];
    uid: string | null;
    email: string;
    buyerName: string;
    phone: string;
    amountPaise: number;
    currency: 'INR';
    status: 'created' | 'paid' | 'failed';
    gatewayOrderId: string;
    gatewayPaymentId: string | null;
    bundleId?: string | null;
    paidAt: string | null;
    createdAt: string;
    updatedAt: string;
}
export declare const DIGITAL_BOOK_MRP_PAISE = 99900;
export declare const DIGITAL_BOOK_PRICE_PAISE = 14900;
export declare const SEED_DIGITAL_BOOK_EDITIONS: DigitalBookEdition[];
export declare const SEED_DIGITAL_BOOK_BUNDLES: DigitalBookBundle[];
export declare const DIGITAL_BOOKS_DIR: string;
export declare function loadDigitalCatalogStore(): DigitalBooksCatalogStore;
export declare function saveDigitalCatalogStore(store: DigitalBooksCatalogStore): void;
export declare function getAllDigitalEditions(includeUnpublished?: boolean): DigitalBookEdition[];
export declare function getActiveDigitalBundles(): DigitalBookBundle[];
export declare const DIGITAL_BOOK_EDITIONS: DigitalBookEdition[];
/**
 * Strict lookup — NEVER falls back to another product if unknown!
 */
export declare function getDigitalEdition(skuOrSlugOrId: string, includeUnpublished?: boolean): DigitalBookEdition | undefined;
/**
 * Server-side authoritative pricing calculator for digital books & bundles.
 * Never trusts client-supplied amounts!
 */
export declare function calculateDigitalOrderTotalPaise(requestedSkus: string[], bundleId?: string | null): {
    valid: boolean;
    error?: string;
    skus: DigitalBookSku[];
    amountPaise: number;
    bundleApplied: string | null;
};
export declare function loadDigitalOrders(): Record<string, DigitalBookOrder>;
export declare function saveDigitalOrders(orders: Record<string, DigitalBookOrder>): void;
export declare function syncDigitalOrderToFirestore(order: DigitalBookOrder): Promise<void>;
export declare function signDigitalAccessToken(orderId: string): string;
export declare function verifyDigitalAccessToken(orderId: string, token: string): boolean;
/**
 * Resolves the private PDF path on disk for an order download.
 * Uses includeUnpublished=true so existing paying customers ALWAYS keep
 * access even if a book is later archived or unpublished!
 */
export declare function getDigitalPdfPath(sku: DigitalBookSku): string | null;
//# sourceMappingURL=digital-books-store.d.ts.map