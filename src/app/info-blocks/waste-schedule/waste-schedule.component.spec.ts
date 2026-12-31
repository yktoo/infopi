import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { WasteScheduleComponent } from './waste-schedule.component';

describe('WasteScheduleComponent', () => {

    let component: WasteScheduleComponent;
    let fixture: ComponentFixture<WasteScheduleComponent>;
    let http: HttpTestingController;

    /** Return an ISO date at midnight UTC, the given number of days from now. */
    const isoDate = (days: number) => {
        const d = new Date();
        return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate() + days)).toISOString();
    };

    const flush = (url: string, body: any) => http.expectOne(r => r.url.endsWith(url)).flush(body);

    const waitForStatus = (status: string) => vi.waitFor(() => expect(component.wcsResource.status()).toBe(status));

    const addresses = [
        {addressId: 'id-none', addition: ''},
        {addressId: 'id-a',    addition: 'A'},
    ];

    const init = async (houseNumberAddition: string) => {
        fixture.componentRef.setInput('config', {
            enabled: true,
            refreshRate: 3600 * 1000,
            postalCode: '1234 aa',
            houseNumber: '12',
            houseNumberAddition,
            maxCount: 6,
        });
        fixture.detectChanges();
        // Let the initial timer tick pass while the resource is still loading, otherwise it'd trigger another request
        await new Promise(resolve => setTimeout(resolve));
    };

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [WasteScheduleComponent],
            providers: [provideHttpClient(), provideHttpClientTesting()],
        })
            .compileComponents();

        http = TestBed.inject(HttpTestingController);
        fixture = TestBed.createComponent(WasteScheduleComponent);
        component = fixture.componentInstance;
    });

    it('is created', async () => {
        await init('');
        expect(component).toBeTruthy();
    });

    it('displays the schedule of the matching address', async () => {
        await init('a');
        flush('/signupNewUser', {idToken: 'token', refreshToken: 'refresh'});

        const req = http.expectOne(r => r.url.endsWith('/address'));
        expect(req.request.headers.get('authorization')).toBe('token');
        expect(req.request.params.get('zipcode')).toBe('1234AA');
        expect(req.request.params.get('housenumber')).toBe('12');
        req.flush(addresses);

        flush('/address/id-a/calendar', [
            {collectionDate: isoDate(5),  fraction: 'Grof Groen'},
            {collectionDate: isoDate(1),  fraction: 'REST'},
            {collectionDate: isoDate(-3), fraction: 'PAPIER'},
        ]);
        await waitForStatus('resolved');
        fixture.detectChanges();

        expect(component.collectionDays()?.map(d => [d.type, d.dateName])).toEqual([['restafval', 'tomorrow'], ['grof groen', '']]);
        const cells = [...fixture.nativeElement.querySelectorAll('.waste-type')] as HTMLElement[];
        expect(cells.map(c => c.textContent.trim())).toEqual(['Restafval', 'Grof Groen']);
        expect(cells[1].classList).toContain('type-grof-groen');
    });

    it('reuses the anonymous user on reload', async () => {
        await init('');
        flush('/signupNewUser', {idToken: 'token', refreshToken: 'refresh'});
        flush('/address', addresses);
        flush('/address/id-none/calendar', null);
        await waitForStatus('resolved');
        expect(component.collectionDays()).toEqual([]);

        component.wcsResource.reload();
        fixture.detectChanges();
        flush('/v1/token', {id_token: 'token2'});
        const req = http.expectOne(r => r.url.endsWith('/address'));
        expect(req.request.headers.get('authorization')).toBe('token2');
    });

    it('fails when the address is unknown', async () => {
        await init('X');
        flush('/signupNewUser', {idToken: 'token', refreshToken: 'refresh'});
        flush('/address', addresses);
        await waitForStatus('error');

        expect(component.wcsResource.error()?.message).toBe('Address is not found at RMN');
        expect(component.collectionDays()).toBeUndefined();
    });
});
