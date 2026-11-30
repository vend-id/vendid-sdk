# VendID MRZ API from Python (requests). Key (first $10/month free): https://vend-id.com/sdk
import requests

with open("passport.jpg", "rb") as f:
    r = requests.post(
        "https://vend-id.com/v1/mrz",
        headers={"Authorization": "Bearer YOUR_KEY"},
        files={"image": f},
    )
print(r.json())  # surname, given_names, document_number, birth_date, ... with check digits
