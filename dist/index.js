"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const luxon_1 = require("luxon");
const envalid_1 = require("envalid");
const dotenv_1 = __importDefault(require("dotenv"));
// used for dev only
dotenv_1.default.config();
luxon_1.Settings.defaultLocale = "en-NZ";
const app = (0, express_1.default)();
app.use(express_1.default.json());
// using the luxon library, saturday (6) and sunday (7)
const weekends = [6, 7];
const env = (0, envalid_1.cleanEnv)(process.env, {
    RATE_1: (0, envalid_1.json)(),
    RATE_2: (0, envalid_1.json)(),
    RATE_3: (0, envalid_1.json)(),
    RATE_4: (0, envalid_1.json)(),
    RATE_5: (0, envalid_1.json)(),
    RATE_6: (0, envalid_1.json)(),
    RATE_7: (0, envalid_1.json)(),
    PORT: (0, envalid_1.num)({ default: 3001 }),
});
function inRate(date, rate) {
    const { start, end } = rate;
    return (date >= start && date <= end);
}
app.get('/pricing/:dateTime', async (req, res) => {
    const { dateTime } = req.params;
    // defaults to 'local' zone
    const dt = luxon_1.DateTime.fromSQL(dateTime);
    const allRates = [env.RATE_1, env.RATE_2, env.RATE_3, env.RATE_4, env.RATE_5, env.RATE_6, env.RATE_7].map(r => ({
        start: luxon_1.DateTime.fromSQL(`${dt.toFormat('yyyy-MM-dd')} ${r.start}`),
        end: luxon_1.DateTime.fromSQL(`${dt.toFormat('yyyy-MM-dd')} ${r.end}`),
        name: r.name,
        price: Number(r.price),
        weekend: r.weekend === 'true',
        weekday: r.weekday === 'true'
    }));
    const isWeekendToday = weekends.includes(dt.weekday);
    const todaysRates = allRates.filter((r) => {
        if (isWeekendToday) {
            return r.weekend;
        }
        else {
            return r.weekday;
        }
    });
    const currentRateIndex = todaysRates.findIndex(r => inRate(dt, r));
    const currentRate = todaysRates[currentRateIndex];
    let nextRate = undefined;
    let nextLowestRate = undefined;
    let arrIndex = currentRateIndex + 1;
    let day = 0;
    let isWeekend = weekends.includes(dt.weekday);
    for (let i = 0; i <= allRates.length - 1; i++) {
        if (arrIndex > allRates.length - 1) {
            arrIndex = 0;
            isWeekend = weekends.includes(dt.plus({ days: ++day }).weekday);
        }
        // if back at the start, exit
        if (arrIndex === currentRateIndex) {
            break;
        }
        const rate = allRates[arrIndex];
        if ((isWeekend && rate.weekend) || (!isWeekend && rate.weekday)) {
            if (nextRate === undefined) {
                nextRate = {
                    ...rate,
                    start: rate.start.plus({ days: day }),
                    end: rate.end.plus({ days: day })
                };
            }
            if (rate.price < currentRate.price) {
                nextLowestRate = {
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
        utc_date: dt.toUTC().toISO(),
        is_weekend: isWeekendToday,
        weekday_index: (dt.weekday + 6) % 7,
        weekday_full: luxon_1.Info.weekdays()[dt.weekday - 1],
        current_price: currentRate.price,
        next_start: nextRate?.start.toISO() ?? null,
        next_price: nextRate?.price ?? null,
        next_lowest_start: nextLowestRate?.start.toISO() ?? null,
        next_lowest_price: nextLowestRate?.price ?? null,
    };
    console.debug(response);
    return res.status(200).send(response);
});
app.listen(env.PORT, () => console.log('App is running'));
