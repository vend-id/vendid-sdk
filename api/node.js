// VendID MRZ API from Node 18+ (global fetch/FormData/Blob). Key (first €10/month free): https://vend-id.com/sdk
import { readFileSync } from 'node:fs';

const form = new FormData();
form.append('image', new Blob([readFileSync('passport.jpg')]), 'passport.jpg');

const res = await fetch('https://vend-id.com/v1/mrz', {
  method: 'POST',
  headers: { Authorization: 'Bearer YOUR_KEY' },
  body: form,
});
console.log(await res.json()); // { surname, given_names, document_number, birth_date, ... }
