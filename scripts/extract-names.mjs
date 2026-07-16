import { readFileSync } from "fs";

const raw = readFileSync("/workspaces/startups/scripts/yc-companies-raw.txt", "utf-8");

const CITY_PREFIXES = [
  "San ", "New York", "Los Angeles", "Palo Alto", "Redwood City",
  "Amsterdam", "Atlanta", "Austin", "Bentonville", "Boston",
  "Durango", "Chicago", "Waterloo", "London", "Bengaluru",
  "Stockholm", "Seattle", "Toronto", "St. ", "Paris",
  "Berlin", "Santa Monica", "Mountain View", "Lehi", "Kirkland",
  "Philadelphia", "San Diego", "San Carlos", "San Mateo",
  "Boulder", "Washington", "San Jose", "Issaquah",
  "Zürich", "Mexico City", "Singapore", "Cork",
  "Tel Aviv", "Tallinn", "Villanova", "Menlo Park",
  "Wilmington", "Miami", "Nantes", "Rio de Janeiro",
  "São Paulo", "Jakarta", "Barcelona", "Zagreb", "Warsaw",
  "Oakland", "Pittsburgh", "Grand Rapids", "Limerick",
  "Prague", "North Vancouver", "Vienna", "Gurugram",
  "Exeter", "Brisbane", "Bucharest",
  "Dublin", "Brussels", "Somerville",
];

const blocks = raw.split(/\n\n+/).map(b => b.trim()).filter(Boolean);

const companies = [];

for (const block of blocks) {
  const lines = block.split("\n").map(l => l.trim()).filter(Boolean);
  if (lines.length < 2) continue;

  const firstLine = lines[0];

  let name = firstLine;
  let location = "";

  for (const prefix of CITY_PREFIXES) {
    const idx = firstLine.indexOf(prefix);
    if (idx > 0) {
      name = firstLine.substring(0, idx).trim();
      location = firstLine.substring(idx);
      break;
    }
  }

  // Clean up trailing junk
  name = name.replace(/[,.\s]+$/, "").trim();

  const tagline = lines[1] || "";
  const catLine = lines.length >= 5 ? lines[4] : "";
  const industry = catLine || "B2B Software";

  companies.push({ name, tagline, industry });
}

process.stdout.write(JSON.stringify(companies));
