// Waste collection schedules data model definitions for the RMN (Burgerportaal) API

/** Response to an anonymous sign-up. */
export interface RawRmnSignUpResponse {
    readonly idToken:      string;
    readonly refreshToken: string;
}

/** Response to an ID token refresh. */
export interface RawRmnTokenResponse {
    readonly id_token: string;
}

export interface RawRmnAddress {
    readonly addressId: string;
    readonly addition?: string | null;
    /* There's more... */
}

export interface RawRmnCollectionDay {
    /** Date in the ISO format, at midnight UTC. */
    readonly collectionDate: string;
    /** Waste type, such as 'REST' or 'Grof Groen'. */
    readonly fraction: string;
    /* There's more... */
}

export type DateName = '' | 'yesterday' | 'today' | 'tomorrow';

/** Derived, improved collection scchedule item. */
export interface WasteCollectionDay {
    type:        string;
    date:        Date;
    dateName:    DateName;
    daysFromNow: number;
}
