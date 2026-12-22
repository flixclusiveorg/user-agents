import * as cheerio from 'cheerio';
import * as fs from 'fs';

// Last published user agents, used when scraping yields nothing.
const previousFile = process.env.PREVIOUS_UA_FILE ?? './gh-pages/user-agents.json';

const desktopRegex = new RegExp('^Mozilla\\/5\\.0 \\((Windows NT 1|Macintosh|X11).*$');
const mobileRegex = new RegExp('^Mozilla\\/5\\.0 \\((iPhone|iPad|Android|Linux; Android).*$');

async function scrape() {
    const desktopUserAgents = [];
    const mobileUserAgents = [];

    try {
        const request = await fetch('https://www.useragents.me');
        if (!request.ok) {
            throw new Error(`HTTP ${request.status}`);
        }
        const $ = cheerio.load(await request.text());

        $('td > textarea').map((_index, el) => {
            const userAgent = $(el).text().trim();
            if (!userAgent.startsWith('Mozilla/5.0 (')) {
                return;
            }

            if (desktopRegex.test(userAgent)) {
                desktopUserAgents.push(userAgent);
            } else if (mobileRegex.test(userAgent)) {
                mobileUserAgents.push(userAgent)
            }
        });
    } catch (error) {
        console.warn(`Failed to scrape user agents: ${error.message}`);
    }

    return { desktop: desktopUserAgents, mobile: mobileUserAgents };
}

function loadPrevious() {
    try {
        const previous = JSON.parse(fs.readFileSync(previousFile, 'utf8'));
        return {
            desktop: Array.isArray(previous.desktop) ? previous.desktop : [],
            mobile: Array.isArray(previous.mobile) ? previous.mobile : [],
        };
    } catch (error) {
        console.warn(`Could not read previous user agents from ${previousFile}: ${error.message}`);
        return { desktop: [], mobile: [] };
    }
}

const scraped = await scrape();
const previous = loadPrevious();

const userAgents = {};
for (const category of ['desktop', 'mobile']) {
    if (scraped[category].length > 0) {
        userAgents[category] = scraped[category].sort();
    } else {
        console.warn(`No ${category} user agents found; reverting to ${previous[category].length} previous ones.`);
        userAgents[category] = previous[category];
    }
}

if (userAgents.desktop.length === 0 && userAgents.mobile.length === 0) {
    console.error('No user agents scraped and no previous ones to fall back to.');
    process.exit(1);
}

const buildDir = './build';
if (!fs.existsSync(buildDir)) {
    fs.mkdirSync(buildDir);
}
fs.writeFileSync(`${buildDir}/user-agents.json`, JSON.stringify(userAgents, null, 2));
fs.writeFileSync(`${buildDir}/user-agents.min.json`, JSON.stringify(userAgents));
