// The visitor's half of the world and their season (docs/adr/0082-weather-at-the-surface.md), from their browser's time
// zone and date, as their hour is: nothing of it leaves the page. Pure: no page.

/** Where every time zone lies in the southern half, and the others that do, from about ten degrees south: nearer the
 * equator the moon lies on its back and there is no winter, so those keep the north's sky. With the old names a
 * browser may still give. */
const SOUTHERN_AREAS = /^(?:Antarctica|Australia|America\/Argentina)\//;
const SOUTHERN_ZONES = new Set(
    `Africa/Blantyre Africa/Gaborone Africa/Harare Africa/Johannesburg Africa/Lubumbashi Africa/Lusaka Africa/Maputo
    Africa/Maseru Africa/Mbabane Africa/Windhoek America/Asuncion America/Bahia America/Buenos_Aires
    America/Campo_Grande America/Catamarca America/Cordoba America/Coyhaique America/Cuiaba America/Jujuy
    America/La_Paz America/Lima America/Mendoza America/Montevideo America/Punta_Arenas America/Rosario
    America/Santiago America/Sao_Paulo Atlantic/South_Georgia Atlantic/St_Helena Atlantic/Stanley Indian/Antananarivo
    Indian/Christmas Indian/Cocos Indian/Comoro Indian/Kerguelen Indian/Mauritius Indian/Mayotte Indian/Reunion
    Pacific/Apia Pacific/Auckland Pacific/Chatham Pacific/Easter Pacific/Efate Pacific/Fiji Pacific/Gambier Pacific/Niue
    Pacific/Norfolk Pacific/Noumea Pacific/Pago_Pago Pacific/Pitcairn Pacific/Rarotonga Pacific/Tahiti
    Pacific/Tongatapu Pacific/Wallis`.split(/\s+/)
);

/** Whether a time zone lies in the southern half. */
export function isSouthern(timeZone: string): boolean {
    return SOUTHERN_AREAS.test(timeZone) || SOUTHERN_ZONES.has(timeZone);
}

/** What the weather is drawn by: winter, the days round Christmas and the new year, or the rest of the year. */
export type Season = 'usual' | 'winter' | 'holidays';

/** Each half's winter, its months as `Date` counts them. */
const WINTER: Record<'north' | 'south', readonly number[]> = { north: [11, 0, 1], south: [5, 6, 7] };
/** The holidays: from this day of December to this day of January. */
const HOLIDAYS = { from: 24, to: 1 } as const;

/** The season on a date, in this half of the world. Christmas falls in the south's summer: the holidays are the
 * north's alone. */
export function seasonOf(date: Date, southern: boolean): Season {
    const month = date.getMonth();
    const day = date.getDate();
    if (!WINTER[southern ? 'south' : 'north'].includes(month)) return 'usual';
    const isHoliday = (month === 11 && day >= HOLIDAYS.from) || (month === 0 && day <= HOLIDAYS.to);
    return isHoliday ? 'holidays' : 'winter';
}
