import { DateTime } from 'luxon';

export interface Rate {
    start: string;
    end: string;
    name: string;
    weekend: string;
    weekday: string;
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

export function toRateModel(date: DateTime, rate: Rate): RateModel {
    return {
        start: DateTime.fromSQL(`${date.toFormat('yyyy-MM-dd')} ${rate.start}`),
        end: DateTime.fromSQL(`${date.toFormat('yyyy-MM-dd')} ${rate.end}`),
        name: rate.name,
        weekend: rate.weekend === 'true',
        weekday: rate.weekday === 'true',
        price_index: rate.price_index,
    };
}

export function rateAppliesOnDate(rate: RateModel, date: DateTime) {
    return isWeekend(date) ? rate.weekend : rate.weekday;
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
