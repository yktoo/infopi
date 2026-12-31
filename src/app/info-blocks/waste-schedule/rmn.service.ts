import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { catchError, map, Observable, of, switchMap, tap, throwError } from 'rxjs';
import { WasteScheduleConfig } from '../../core/config/config';
import { RawRmnAddress, RawRmnCollectionDay, RawRmnSignUpResponse, RawRmnTokenResponse } from './models';

/** Public Firebase client key of the Burgerportaal web app: it identifies the app and isn't a secret. */
const FIREBASE_KEY = 'AIzaSyA6NkRqJypTfP-cjWzrZNFJzPUbBaGjOdk';

/** Base URL for RMN (organisation 138204213564933597) in the Burgerportaal API. */
const API_URL = 'https://europe-west3-burgerportaal-production.cloudfunctions.net/exposed/organisations/138204213564933597';

/**
 * Client for the (undocumented) Burgerportaal API, which provides waste collection schedules of RMN (Reinigingsbedrijf
 * Midden Nederland).
 */
@Injectable({
    providedIn: 'root',
})
export class RmnService {

    private readonly http = inject(HttpClient);

    /** Long-lived token of the anonymous user, kept in order not to register a new user on every refresh. */
    private refreshToken?: string;

    /**
     * Fetch the waste collection calendar for the configured address.
     */
    getCalendar(config: WasteScheduleConfig): Observable<RawRmnCollectionDay[]> {
        return this.authenticate().pipe(
            map(token => new HttpHeaders({authorization: token})),
            switchMap(headers => this.getAddressId(config, headers).pipe(
                switchMap(id => this.http.get<RawRmnCollectionDay[] | null>(`${API_URL}/address/${id}/calendar`, {headers})))),
            // The API responds with an empty 204 when there's no data
            map(days => days ?? []));
    }

    /**
     * Obtain a (short-lived) ID token, reusing the existing anonymous user if possible.
     */
    private authenticate(): Observable<string> {
        if (!this.refreshToken) {
            return this.signUp();
        }
        return this.http
            .post<RawRmnTokenResponse>(
                'https://securetoken.googleapis.com/v1/token',
                new HttpParams({fromObject: {grant_type: 'refresh_token', refresh_token: this.refreshToken}}),
                {params: {key: FIREBASE_KEY}})
            .pipe(
                map(r => r.id_token),
                // The refresh token isn't accepted anymore: start over with a new user
                catchError(() => this.signUp()));
    }

    /**
     * Register a new anonymous user and return its ID token.
     */
    private signUp(): Observable<string> {
        return this.http
            .post<RawRmnSignUpResponse>(
                'https://www.googleapis.com/identitytoolkit/v3/relyingparty/signupNewUser',
                null,
                {params: {key: FIREBASE_KEY}})
            .pipe(
                tap(r => this.refreshToken = r.refreshToken),
                map(r => r.idToken));
    }

    /**
     * Look up the ID of the configured address. Fails if there's no exact match, rather than showing the schedule of
     * another address.
     */
    private getAddressId(config: WasteScheduleConfig, headers: HttpHeaders): Observable<string> {
        const addition = config.houseNumberAddition.trim().toUpperCase();
        return this.http
            .get<RawRmnAddress[] | null>(`${API_URL}/address`, {
                headers,
                params: {
                    zipcode:     config.postalCode.replace(/\s/g, '').toUpperCase(),
                    housenumber: config.houseNumber,
                },
            })
            .pipe(switchMap(addresses => {
                const address = addresses?.find(a => (a.addition ?? '').trim().toUpperCase() === addition);
                return address ? of(address.addressId) : throwError(() => new Error('Address is not found at RMN'));
            }));
    }
}
