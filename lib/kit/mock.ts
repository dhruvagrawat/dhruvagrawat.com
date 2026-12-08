/* Fake data for mock JSON / CSV / names. Small built-in lists, no network. */
const FIRST = "James Olivia Liam Emma Noah Ava Aarav Diya Mateo Sofia Kenji Yuki Amara Kwame Chloe Lucas Isabella Arjun Priya Omar Fatima Leo Mia Ethan Zara Hugo Elena Ivan Anya Mohammed Layla Daniel Grace Ravi Ananya Tom Sara Felix Nora".split(" ")
const LAST = "Smith Johnson Patel Sharma Garcia Rossi Müller Tanaka Okafor Kim Nguyen Brown Silva Martin Khan Singh Lopez Dubois Novak Andersson Cohen Hughes Mensah Rahman Costa Ivanova Walker Chen Gupta Moreau".split(" ")
const CITY = "London Mumbai New York Tokyo Berlin Paris Toronto Sydney Lagos São Paulo Delhi Seoul Madrid Dubai Singapore Nairobi Austin Dublin Amsterdam Bangalore".split(/\s(?=[A-Z])/)
const COUNTRY = "United Kingdom,India,United States,Japan,Germany,France,Canada,Australia,Nigeria,Brazil,South Korea,Spain,UAE,Singapore,Kenya,Ireland,Netherlands".split(",")
const COMPANY = "Acme Globex Initech Umbrella Stark Wayne Hooli Vandelay Pied Piper Soylent Wonka Tyrell Cyberdyne Massive Dynamic".split(/\s(?=[A-Z])/)
const WORDS = "lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat".split(" ")
const STREET = "Main St,Oak Ave,Park Lane,High Street,Maple Rd,Station Rd,Church St,Elm Drive,Lake View,Hill Road".split(",")

const r = (n: number) => crypto.getRandomValues(new Uint32Array(1))[0] % n
export const pick = <T,>(a: T[]) => a[r(a.length)]
export const randInt = (min: number, max: number) => min + r(max - min + 1)

export const FIELDS = ["id", "uuid", "firstName", "lastName", "fullName", "email", "phone", "username", "age", "city", "country", "address", "company", "jobTitle", "price", "quantity", "boolean", "date", "datetime", "url", "ipv4", "color", "sentence", "paragraph", "status"] as const
export type Field = (typeof FIELDS)[number]

const JOBS = "Engineer,Designer,Product Manager,Data Analyst,Marketing Lead,Sales Rep,Accountant,Teacher,Nurse,Chef,Writer,Architect".split(",")

export function fake(f: string, i: number): string | number | boolean {
  const fn = pick(FIRST)
  const ln = pick(LAST)
  switch (f) {
    case "id":
      return i + 1
    case "uuid":
      return crypto.randomUUID()
    case "firstName":
      return fn
    case "lastName":
      return ln
    case "fullName":
      return `${fn} ${ln}`
    case "email":
      return `${fn}.${ln}${randInt(1, 99)}@example.com`.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "")
    case "phone":
      return `+1 555 ${String(randInt(100, 999))} ${String(randInt(1000, 9999))}`
    case "username":
      return `${fn.toLowerCase()}_${randInt(10, 9999)}`
    case "age":
      return randInt(18, 80)
    case "city":
      return pick(CITY)
    case "country":
      return pick(COUNTRY)
    case "address":
      return `${randInt(1, 999)} ${pick(STREET)}, ${pick(CITY)}`
    case "company":
      return `${pick(COMPANY)} ${pick(["Inc", "Ltd", "Labs", "Group", "Co"])}`
    case "jobTitle":
      return `${pick(["Senior ", "Lead ", "", "Junior ", "Principal "])}${pick(JOBS)}`
    case "price":
      return Math.round(randInt(100, 99999)) / 100
    case "quantity":
      return randInt(1, 50)
    case "boolean":
      return r(2) === 1
    case "date":
      return new Date(Date.now() - randInt(0, 3 * 365) * 864e5).toISOString().slice(0, 10)
    case "datetime":
      return new Date(Date.now() - randInt(0, 3 * 365 * 864e2) * 1000).toISOString()
    case "url":
      return `https://example.com/${pick(WORDS)}/${randInt(1, 999)}`
    case "ipv4":
      return `${randInt(1, 223)}.${randInt(0, 255)}.${randInt(0, 255)}.${randInt(1, 254)}`
    case "color":
      return "#" + randInt(0, 0xffffff).toString(16).padStart(6, "0")
    case "sentence":
      return lorem(randInt(6, 14))
    case "paragraph":
      return Array.from({ length: randInt(3, 5) }, () => lorem(randInt(8, 16))).join(" ")
    case "status":
      return pick(["active", "pending", "inactive", "archived"])
    default:
      return ""
  }
}

export function lorem(n: number, classic = false) {
  const w = Array.from({ length: n }, (_, i) => (classic && i < 5 ? WORDS[i] : pick(WORDS)))
  const s = w.join(" ")
  return s.charAt(0).toUpperCase() + s.slice(1) + "."
}

export function mockRows(fields: string[], n: number) {
  return Array.from({ length: n }, (_, i) => Object.fromEntries(fields.map((f) => [f, fake(f, i)])))
}

export const FIRST_NAMES = FIRST
export const LAST_NAMES = LAST
