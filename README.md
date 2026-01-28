# Brown CAB Schedule Exporter

A Chrome extension that exports your Brown University course schedule from CAB (Courses @ Brown) to any calendar app.

## Features

- **One-click export** - Download your entire schedule as a calendar file
- **Works with any calendar** - Google Calendar, Apple Calendar, Outlook, and more
- **Automatic semester dates** - Pre-configured for current Brown semesters
- **No account required** - Just install and export

## Installation

### From Chrome Web Store
*Coming soon*

### Manual Installation (Developer Mode)
1. Download or clone this repository
2. Open Chrome and go to `chrome://extensions/`
3. Enable **Developer mode** (toggle in top right)
4. Click **Load unpacked** and select this folder
5. The extension icon will appear in your toolbar

## How to Use

1. Go to [cab.brown.edu](https://cab.brown.edu/) and log in
2. Click the **Calendar** icon to view your weekly schedule
3. Click the extension icon in your toolbar
4. Select your semester dates
5. Click **Download Calendar File**
6. Import the `.ics` file into your calendar app

## Importing Your Schedule

### Google Calendar
1. Go to [calendar.google.com](https://calendar.google.com)
2. Click the gear icon → **Settings**
3. Click **Import & Export** → **Import**
4. Select your downloaded `.ics` file
5. Choose which calendar to add events to
6. Click **Import**

### Apple Calendar (Mac/iPhone)
1. Open Calendar app
2. **File** → **Import**
3. Select your `.ics` file
4. Choose calendar and click **Import**

### Microsoft Outlook
1. Open Outlook
2. **File** → **Open & Export** → **Import/Export**
3. Choose **Import an iCalendar (.ics) file**
4. Select your file and click **Import**

## Troubleshooting

**"No courses found"**
- Make sure you're on the Calendar view in CAB (click the calendar icon)
- Your courses should be visible in the weekly grid
- Try refreshing the page

**"Not on Calendar page"**
- Navigate to your schedule view in CAB
- The page should show Mon/Tue/Wed/Thu/Fri columns with time slots

**Wrong times in calendar**
- Make sure you selected the correct semester dates before exporting
- You can use custom dates if the presets don't match your needs

## Privacy

- All data stays on your computer
- No information is sent to external servers
- No account or login required

## Support

If you encounter issues, please [open an issue](https://github.com/your-username/cab-export/issues) with:
- What you were trying to do
- What happened instead
- A screenshot if possible

---

Made for Brown University students
