import express from 'express';
import { DateTime, Info, Settings } from 'luxon';
import { cleanEnv, json, num } from 'envalid';
import dotenv from 'dotenv';
import { Rate, getNextRates, validateRates } from './pricing';

// used for dev only
dotenv.config();

Settings.defaultLocale = "en-NZ";

const app = express();
app.use(express.json());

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

app.get('/pricing/:dateTime', async (req, res) => {
    const { dateTime } = req.params;

    // defaults to 'local' zone
    const dt = DateTime.fromSQL(dateTime);

    if (!dt.isValid) {
        return res.status(400).send({ error: 'Invalid dateTime format', reason: dt.invalidReason, explanation: dt.invalidExplanation });
    }

    const rawRates: Rate[] = [env.RATE_1, env.RATE_2, env.RATE_3, env.RATE_4, env.RATE_5, env.RATE_6, env.RATE_7];
    const validationErrors = validateRates(rawRates);

    if (validationErrors.length > 0) {
        return res.status(400).send({
            error: 'Invalid rate configuration',
            details: validationErrors,
        });
    }

    const { currentRate, nextRates } = getNextRates(dt, rawRates, 2);

    if (!currentRate) {
        return res.status(404).send({ error: 'No rate found for the provided date/time' });
    }

    const [nextRate, laterRate] = nextRates;

    const response = { 
        query_date: dateTime, 
        local_date: dt.toISO(), 
        utc_date:dt.toUTC().toISO(), 
        is_weekend: currentRate.weekend,
        weekday_index: (dt.weekday + 6) % 7, 
        weekday_full: Info.weekdays()[dt.weekday - 1],
        current_name: currentRate.name,
        current_price_index: currentRate.price_index,
        next_name: nextRate?.name ?? null,
        next_start: nextRate?.start.toISO() ?? null,
        next_price_index: nextRate?.price_index ?? null,
        later_name: laterRate?.name ?? null,
        later_start: laterRate?.start.toISO() ?? null,
        later_price_index: laterRate?.price_index ?? null,
     }

    console.debug(response)

    return res.status(200).send(response)
});

app.listen(env.PORT, () => console.log('App is running'));