import { DateTime } from 'luxon';

export interface Rate {
    start: string;
    end: string;
    name: string;
    weekend?: string;
    weekday?: string;
    price_index: string;
}

export interface RateModel {
    start: DateTime;
    end: DateTime;
    name: string;
    weekend: boolean;
    weekday: boolean;
    price_index: string;
}

const weekends = [6, 7];

export function isWeekend(date: DateTime) {
    return weekends.includes(date.weekday);
}

function parseBooleanString(value?: string) {
    if (value === 'true') return true;
    if (value === 'false') return false;
    return false;
}

function buildDateTime(date: DateTime, time: string) {
    return DateTime.fromSQL(`${date.toFormat('yyyy-MM-dd')} ${time}`);
}

export function toRateModel(date: DateTime, rate: Rate): RateModel {
    return {
        start: buildDateTime(date, rate.start),
        end: buildDateTime(date, rate.end),
        name: rate.name,
        weekend: parseBooleanString(rate.weekend),
        weekday: parseBooleanString(rate.weekday),
        price_index: rate.price_index,
    };
}

export function rateAppliesOnDate(rate: RateModel, date: DateTime) {
    return isWeekend(date) ? rate.weekend : rate.weekday;
}

function timeRangesOverlap(a: RateModel, b: RateModel) {
    return a.start <= b.end && b.start <= a.end;
}

function overlapCandidate(a: RateModel, b: RateModel) {
    return (a.weekday && b.weekday) || (a.weekend && b.weekend);
}

export function validateRates(rawRates: Rate[]) {
    const errors: string[] = [];

    const referenceDate = DateTime.fromISO('2026-01-01');
    const models = rawRates.map(rate => toRateModel(referenceDate, rate));

    for (let i = 0; i < models.length; i += 1) {
        for (let j = i + 1; j < models.length; j += 1) {
            const left = models[i];
            const right = models[j];

            if (!overlapCandidate(left, right)) {
                continue;
            }

            if (timeRangesOverlap(left, right)) {
                const overlapDays = [];
                if (left.weekday && right.weekday) overlapDays.push('weekday');
                if (left.weekend && right.weekend) overlapDays.push('weekend');
                errors.push(
                    `Rate ${i + 1} (${left.name}) overlaps with Rate ${j + 1} (${right.name}) on ${overlapDays.join(' and ')}. ` +
                    `Times: ${left.start.toFormat('HH:mm:ss')}-${left.end.toFormat('HH:mm:ss')} and ${right.start.toFormat('HH:mm:ss')}-${right.end.toFormat('HH:mm:ss')}.`
                );
            }
        }
    }

    return errors;
}

export function getRateForDateTime(date: DateTime, rawRates: Rate[]): RateModel | undefined {
    return rawRates
        .map(rawRate => toRateModel(date, rawRate))
        .find(rate => rateAppliesOnDate(rate, date) && date >= rate.start && date <= rate.end);
}

export function getNextRates(date: DateTime, rawRates: Rate[], count = 2): { currentRate?: RateModel; nextRates: RateModel[] } {
    const currentRate = getRateForDateTime(date, rawRates);

    const currentRateIndex = currentRate
        ? rawRates.findIndex(rawRate =>
            rawRate.name === currentRate.name &&
            rawRate.start === currentRate.start.toFormat('HH:mm:ss') &&
            rawRate.end === currentRate.end.toFormat('HH:mm:ss')
        )
        : -1;

    const results: RateModel[] = [];
    let index = currentRateIndex >= 0 ? currentRateIndex + 1 : 0;
    let dayOffset = 0;

    while (results.length < count) {
        if (index >= rawRates.length) {
            index = 0;
            dayOffset += 1;
        }

        const candidateDate = date.plus({ days: dayOffset });
        const candidateRate = toRateModel(candidateDate, rawRates[index]);

        if (!rateAppliesOnDate(candidateRate, candidateDate)) {
            index += 1;
            continue;
        }

        const previousName = results.length > 0
            ? results[results.length - 1].name
            : currentRate?.name;

        if (previousName && candidateRate.name === previousName) {
            index += 1;
            continue;
        }

        results.push(candidateRate);
        index += 1;
    }

    return { currentRate, nextRates: results };
}
