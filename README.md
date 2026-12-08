# IP Phone Centralized Document Management & Smart Search System

A corporate document management, automated data extraction, multi-year analytics, and smart search web application for IP Phone inventories, warranties, repairs, DOA approvals, and CAPEX records.

## Key Features
- **Corporate Dashboard**: Tracks Total IP Phones, Total Records, Total Uploaded Documents, Year-wise Records, Active IP Phones, Faulty IP Phones, Warranty Expired, Under Repair, and Replacement Records.
- **Bulk Folder Upload**: Upload entire year folders (2025, 2026, 2027, 2028, and any future year) including nested subfolders with `.xlsx`, `.xls`, `.csv`, `.docx`, `.doc`, and `.pdf` files.
- **Automated Extraction & 16 Categories**: Automatically scans spreadsheets, Word documents, and PDFs to extract Employee Name, Serial Number, IP Address, MAC Address, Extension, Asset Tag, Department, Location, Model, Vendor, Warranty, and Status.
- **Original Document Access**: Every search result links directly to its original file, folder path, Excel sheet name, row number, or PDF page, with built-in preview and original file download.
- **Non-Destructive Duplicate Detection**: Flags duplicate serial numbers, MAC addresses, asset tags, or identical files without deleting or modifying original documents.
- **Export to Excel**: One-click `.xlsx` export of filtered search results.

---

## Simple Step-by-Step Deployment Guide (GitHub + Netlify)

You do **not** need to write or edit any code to publish this website.

### Step 1: Upload Project to GitHub
1. Download/extract the complete project ZIP folder to your computer.
2. Go to [github.com](https://github.com) and sign in (or create a free account).
3. Click **New repository**, enter a name (for example `ip-phone-dms`), and click **Create repository**.
4. Click **uploading an existing file**, drag and drop all files and folders from your extracted project folder (keep `index.html`, `package.json`, `netlify.toml`, `firebase-applet-config.json`, `src/`, etc. in the root of the repository), and click **Commit changes**.

### Step 2: Publish on Netlify
1. Go to [app.netlify.com](https://app.netlify.com) and sign in with your GitHub account.
2. Click **Add new site** → **Import an existing project** → **GitHub**.
3. Select your `ip-phone-dms` repository.
4. Netlify will automatically read `netlify.toml`:
   - **Build command**: `npm run build`
   - **Publish directory**: `dist`
5. Click **Deploy site**. Within 1–2 minutes, Netlify will give you a live public URL (for example `https://your-site-name.netlify.app`).

### Step 3: Authorize Your Live Netlify Domain in Firebase
1. Open the [Firebase Console](https://console.firebase.google.com/) and select your provisioned project.
2. Go to **Authentication** → **Settings** → **Authorized domains**.
3. Click **Add domain** and paste your Netlify domain (for example `your-site-name.netlify.app`).
4. Save changes. Your Google Sign-In and cloud Firestore database are now live on your public website.
