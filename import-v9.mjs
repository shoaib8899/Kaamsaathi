import sqlite from "node:sqlite";
import { existsSync, copyFileSync, constants } from "node:fs";
import { fileURLToPath } from "node:url";
const Database = sqlite.Database ?? sqlite.DatabaseSync;
const source = fileURLToPath(
  new URL("../kaamsaathi-v9/server/kaamsaathi.db", import.meta.url),
);
const target = fileURLToPath(
  new URL("./server/kaamsaathi.db", import.meta.url),
);
if (existsSync(target))
  throw Error("Version 10 already has a database. No files changed.");
if (!existsSync(source))
  throw Error("Place kaamsaathi-v10 beside kaamsaathi-v9 first.");
const old = new Database(source, { readOnly: true });
const count = old.prepare("SELECT count(*) n FROM bookings").get().n;
old.prepare("VACUUM INTO ?").run(target);
old.close();
console.log("Copied " + count + " bookings. Original database retained.");
const settings=new URL("../kaamsaathi-v9/server/.env",import.meta.url);
const local=new URL("./server/.env",import.meta.url);
if(existsSync(settings)&&!existsSync(local)){
 copyFileSync(settings,local,constants.COPYFILE_EXCL);
 console.log("Copied V9 mail settings privately.");
}else console.log(existsSync(local)?"Kept V10 settings.":"No V9 .env found. Preview mode only.");
