import express from 'express';
import { DateTime, Info, Settings } from 'luxon';
import { cleanEnv, json, num } from 'envalid'
import dotenv from 'dotenv';

// used for dev only
dotenv.config();

Settings.defaultLocale = "en-NZ";

interface Rate {
    start: string;
    end: string;
    name: string;
    weekend: string;
    weekday: string;
    price_glance: string;
    price_glance_text: string;
}

interface RateModel {
    start: DateTime;
    end: DateTime;
    name: string;
    weekend: boolean;
    weekday: boolean;
    price_glance: string;
    price_glance_text: string;
}

const app = express();
app.use(express.json());

// using the luxon library, saturday (6) and sunday (7)
const weekends = [6,7]

const env = cleanEnv(process.env, {
    RATE_1: json<Rate>(),
    RATE_2: json<Rate>(),    
    RATE_3: json<Rate>(),
    RATE_4: json<Rate>(),
    RATE_5: json<Rate>(),
    RATE_6: json<Rate>(),
    RATE_7: json<Rate>(),
    PORT: num({ default: 3001 }),    
  })

function inRate (date: DateTime, rate: RateModel) {
    const { start, end } = rate;

    const isWeekend = weekends.includes(date.weekday);

    return (((isWeekend && rate.weekend) || (!isWeekend && rate.weekday)) && date >= start && date <= end)
}

app.get('/pricing/:dateTime', async (req, res) => {
    const { dateTime } = req.params;

    // defaults to 'local' zone
    const dt = DateTime.fromSQL(dateTime);

    const allRates: RateModel[] = [env.RATE_1,env.RATE_2,env.RATE_3,env.RATE_4,env.RATE_5,env.RATE_6,env.RATE_7].map(r => ({
        start: DateTime.fromSQL(`${dt.toFormat('yyyy-MM-dd')} ${r.start}`),
        end: DateTime.fromSQL(`${dt.toFormat('yyyy-MM-dd')} ${r.end}`),
        name: r.name,
        weekend: r.weekend === 'true',
        weekday: r.weekday === 'true',
        price_glance: r.price_glance,
        price_glance_text: r.price_glance_text,
     }));
    
    const isWeekendToday = weekends.includes(dt.weekday);

    const currentRateIndex = allRates.findIndex(r => inRate(dt, r));

    const currentRate = allRates[currentRateIndex];
    let nextRate = undefined;
    let laterRate = undefined;

    let arrIndex = currentRateIndex+1;
    let day = 0;
    let isWeekend = weekends.includes(dt.weekday);

    for (let i = 0; i <= allRates.length-1; i++) {
        if (arrIndex > allRates.length-1) {
            arrIndex = 0;
            isWeekend = weekends.includes(dt.plus({ days: ++day }).weekday);
        } 

        // if back at the start, exit
        if (arrIndex === currentRateIndex) {
            break;
        }
        
        const rate = allRates[arrIndex];

        if ((isWeekend && rate.weekend) || (!isWeekend && rate.weekday)) {
            // exclude the rate if it has the same name as the current rate
            if (rate.name !== currentRate.name && nextRate === undefined) {
                nextRate = {
                    ...rate,
                    start: rate.start.plus({ days: day }),
                    end: rate.end.plus({ days: day })
                };
            }

            // exclude the rate if it has the same name as the next rate
            if (nextRate !== undefined && rate.name !== nextRate.name && laterRate === undefined) {
                laterRate = {
                    ...rate,
                    start: rate.start.plus({ days: day }),
                    end: rate.end.plus({ days: day })
                };
                break;
            }
        }

        arrIndex++;
    }

    const response = { 
        query_date: dateTime, 
        local_date: dt.toISO(), 
        utc_date:dt.toUTC().toISO(), 
        is_weekend: isWeekendToday, 
        weekday_index: (dt.weekday + 6) % 7, 
        weekday_full: Info.weekdays()[dt.weekday - 1],
        current_name: currentRate.name,
        current_price_glance: currentRate.price_glance,
        current_price_glance_text: currentRate.price_glance_text,
        next_name: nextRate?.name ?? null,
        next_start: nextRate?.start.toISO() ?? null,
        next_price_glance: nextRate?.price_glance ?? null,
        next_price_glance_text: nextRate?.price_glance_text ?? null,
        later_name: laterRate?.name ?? null,
        later_start: laterRate?.start.toISO() ?? null,
        later_price_glance: laterRate?.price_glance ?? null,
        later_price_glance_text: laterRate?.price_glance_text ?? null,
     }

    console.debug(response)

    return res.status(200).send(response)
});

app.listen(env.PORT, () => console.log('App is running'));