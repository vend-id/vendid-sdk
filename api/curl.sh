#!/usr/bin/env bash
# VendID MRZ API — one request. Get a key (first €10/month free): https://vend-id.com/sdk
set -euo pipefail

# No passport handy? Grab the ICAO specimen.
curl -o passport.jpg https://vend-id.com/sdk/specimen.jpg

curl https://vend-id.com/v1/mrz \
  -H "Authorization: Bearer YOUR_KEY" \
  -F image=@passport.jpg
# → JSON: surname, given_names, document_number, birth_date, … with check digits.
