import { Component, computed, effect, inject, input } from '@angular/core';
import { DatePipe, TitleCasePipe } from '@angular/common';
import { rxResource } from '@angular/core/rxjs-interop';
import { Subscription, timer } from 'rxjs';
import { WasteScheduleConfig } from '../../core/config/config';
import { SpinnerDirective } from '../../core/spinner/spinner.directive';
import { DateName, WasteCollectionDay } from './models';
import { RmnService } from './rmn.service';

@Component({
    selector: 'app-waste-schedule',
    imports: [
        DatePipe,
        SpinnerDirective,
        TitleCasePipe,
    ],
    templateUrl: './waste-schedule.component.html',
    styleUrl: './waste-schedule.component.scss',
})
export class WasteScheduleComponent {

    /** Maps lowercased RMN waste types to the displayed ones. Unlisted types are displayed as is. */
    private static readonly wasteTypeMap: Readonly<Record<string, string | undefined>> = {
        'rest':  'restafval',
        'gft+e': 'gft',
        'gfte':  'gft',
        'opk':   'papier',
        'pbd':   'pmd',
    };

    private readonly rmn = inject(RmnService);

    /** Component configuration. */
    readonly config = input.required<WasteScheduleConfig>();

    /** Waste collection schedule resource. */
    readonly wcsResource = rxResource({
        params: () => this.config(),
        stream: ({params}) => this.rmn.getCalendar(params),
    });

    /** Waste collection data being displayed. */
    readonly collectionDays = computed<WasteCollectionDay[] | undefined>(() => {
        if (!this.wcsResource.hasValue()) {
            return undefined;
        }

        // Calculate the "today's midnight"
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const todayTime = today.getTime();
        const oneDay = 24 * 3600 * 1000;

        // Process the raw days
        return this.wcsResource.value()
            // Convert into a "parsed" model
            .map<WasteCollectionDay>(rd => {
                // Parse the string into a Date
                const date = new Date(rd.collectionDate);

                // Determine the "date name"
                let dateName: DateName = '';
                const tDiff = todayTime - date.getTime();
                if (tDiff > 0 && tDiff <= oneDay) {
                    dateName = 'yesterday';
                } else if (tDiff <= 0 && tDiff > -oneDay) {
                    dateName = 'today';
                } else if (tDiff <= -oneDay && tDiff > -2*oneDay) {
                    dateName = 'tomorrow';
                }
                const fraction = rd.fraction.trim().toLowerCase();
                const type = WasteScheduleComponent.wasteTypeMap[fraction] ?? fraction;
                return {type, date, dateName, daysFromNow: Math.floor(-tDiff / oneDay)};
            })
            // Sort by date
            .sort((a, b) => a.date.getTime() - b.date.getTime())
            // Only keep dates starting yesterday on
            .filter(d => d.date.getTime() >= todayTime - oneDay)
            // Limit the number of days
            .slice(0, this.config().maxCount);

    });

    constructor() {
        // (Re)subscribe on periodic updates
        let t: Subscription;
        effect(onCleanup => {
            t = timer(0, this.config().refreshRate).subscribe(() => this.wcsResource.reload());
            onCleanup(() => t.unsubscribe());
        });
    }
}
