# Mailgun Lead Ingest Setup Guide

## Overview

Your ERP is configured to receive leads from CarGurus, CarsForSale, and other lead sources via email. The system works like this:

1. CarGurus / CarsForSale send ADF/XML lead emails to `leads@mail.chiefspursuitsurplus.com`
2. Mailgun receives the email and POSTs the data to your ERP webhook
3. The ERP parses the ADF/XML, extracts contact + vehicle info, and creates a lead in the Leads Inbox
4. You can review, update status, and convert leads to CRM customers + deals with one click

---

## Step 1: Create a Mailgun Account

1. Go to [https://www.mailgun.com](https://www.mailgun.com) and sign up (free tier works)
2. The free tier includes **inbound email routing** which is all you need
3. Verify your account with a credit card (required by Mailgun even for free tier)

---

## Step 2: Add Your Domain to Mailgun

1. In the Mailgun dashboard, go to **Sending → Domains → Add New Domain**
2. Enter: `mail.chiefspursuitsurplus.com`
   - Using the `mail.` subdomain means it won't conflict when you transfer the root domain to Shopify
3. Mailgun will provide DNS records to verify ownership

---

## Step 3: Add DNS Records

Go to your domain registrar (wherever `chiefspursuitsurplus.com` is registered) and add these records:

### MX Records (Required for receiving email)

| Type | Host/Name                     | Priority | Value                    |
|------|-------------------------------|----------|--------------------------|
| MX   | mail.chiefspursuitsurplus.com | 10       | mxa.mailgun.org          |
| MX   | mail.chiefspursuitsurplus.com | 10       | mxb.mailgun.org          |

### TXT Records (Required for domain verification + SPF)

| Type | Host/Name                     | Value                                                                 |
|------|-------------------------------|-----------------------------------------------------------------------|
| TXT  | mail.chiefspursuitsurplus.com | v=spf1 include:mailgun.org ~all                                      |

### CNAME Record (DKIM signing — Mailgun will give you the exact value)

| Type  | Host/Name                                               | Value                              |
|-------|----------------------------------------------------------|------------------------------------|
| CNAME | (Mailgun provides this, usually `k1._domainkey.mail...`) | (Mailgun provides this value)      |

> **Note:** The exact CNAME hostname and value come from Mailgun's domain setup wizard. They change per account.

### Wait for Verification

- DNS propagation takes 15 minutes to 48 hours
- Click **Verify DNS Settings** in Mailgun to check status
- All records must show green checkmarks before inbound routing works

---

## Step 4: Create an Inbound Route in Mailgun

1. In Mailgun, go to **Receiving → Create Route**
2. Configure:
   - **Expression Type:** Match Recipient
   - **Recipient:** `leads@mail.chiefspursuitsurplus.com`
   - **Actions:** Check **Forward** and enter your webhook URL:
     ```
     https://www.perplexity.ai/computer/a/chiefs-pursuit-surplus-erp-crm-SXd_WLcpRvy2IkbOFhC1jA/port/5000/api/leads/ingest
     ```
   - **Priority:** 0 (default)
   - Check **Stop** to prevent further processing
3. Click **Create Route**

> **Important:** The webhook URL above assumes your current deployment. If you move to self-hosted, update this URL to point to your server's `/api/leads/ingest` endpoint.

---

## Step 5: Configure CarGurus Lead Delivery

1. Log into your **CarGurus Dealer Dashboard**
2. Go to **Settings → Lead Delivery** (or Notifications)
3. Add a new email destination: `leads@mail.chiefspursuitsurplus.com`
4. Make sure **ADF/XML format** is selected (CarGurus supports this natively)
5. Save and send a test lead to verify

---

## Step 6: Configure CarsForSale Lead Delivery

1. Log into your **CarsForSale Dealer Dashboard**
2. Go to **Settings → Lead Notifications**
3. Set the lead notification email to: `leads@mail.chiefspursuitsurplus.com`
4. CarsForSale sends leads as ADF/XML by default
5. Save and verify with a test lead

---

## Step 7: Test the Pipeline

### Option A: Send a test email manually

Send an email to `leads@mail.chiefspursuitsurplus.com` from any email account. It will be ingested as an "other" source lead with the email body contents extracted.

### Option B: Send a test ADF/XML email

Send an email to `leads@mail.chiefspursuitsurplus.com` with this body:

```xml
<?adf version="1.0"?>
<adf>
  <prospect>
    <customer>
      <contact>
        <name>
          <part type="first">Test</part>
          <part type="last">Lead</part>
        </name>
        <email>test@example.com</email>
        <phone type="voice">(555) 000-0000</phone>
      </contact>
    </customer>
    <vehicle>
      <year>2024</year>
      <make>Ford</make>
      <model>F-150</model>
      <vin>1FTFW1E50RFA00000</vin>
    </vehicle>
    <comments>This is a test lead from the setup guide</comments>
  </prospect>
</adf>
```

### Verify in the ERP

1. Log into the ERP as admin
2. Go to **Leads Inbox**
3. The test lead should appear within 1-2 minutes
4. Check that name, email, phone, and vehicle info were parsed correctly

---

## Troubleshooting

| Issue | Solution |
|-------|----------|
| Leads not appearing | Check Mailgun → Receiving → Logs for delivery attempts. Verify DNS records are green. |
| "Webhook failed" in Mailgun logs | Verify the webhook URL is correct and the server is running. The endpoint must return HTTP 200. |
| Lead shows as "other" source | The system detects source from email From/Subject. If CarGurus/CarsForSale leads show as "other", the detection keywords may need updating. |
| Missing contact info | The ADF/XML parser handles standard ADF format. If a source sends non-standard XML, the raw payload is still stored for manual review. |
| DNS not verifying | MX records can take up to 48 hours. TXT records are usually faster. Try "Verify" again after waiting. |

---

## Architecture Notes

- **Subdomain approach:** Using `mail.chiefspursuitsurplus.com` keeps email routing separate from your main domain. When you transfer `chiefspursuitsurplus.com` to Shopify, the `mail.` subdomain MX records stay intact — no lead interruption.
- **Webhook security:** Currently the ingest endpoint accepts any POST. For production, consider adding Mailgun webhook signature verification.
- **Raw payload storage:** Every inbound email's raw data is stored in the lead record for audit/debugging purposes.
- **Source detection:** The system auto-detects CarGurus, CarsForSale, Cars.com, and AutoTrader from email metadata. Other sources are tagged "other" — you can always see the raw payload.
