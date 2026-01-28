// ICS File Export Solution for Brown CAB Schedule Exporter
// This creates downloadable .ics files that can be imported into any calendar

class ICSExporter {
    constructor() {
        this.version = '2.0';
        this.prodId = '-//Brown University//CAB Schedule Exporter//EN';
        this.timezone = 'America/New_York';
    }

    // Generate VTIMEZONE component for America/New_York (EST/EDT)
    getTimezoneComponent() {
        return `BEGIN:VTIMEZONE\r
TZID:America/New_York\r
X-LIC-LOCATION:America/New_York\r
BEGIN:DAYLIGHT\r
TZOFFSETFROM:-0500\r
TZOFFSETTO:-0400\r
TZNAME:EDT\r
DTSTART:19700308T020000\r
RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU\r
END:DAYLIGHT\r
BEGIN:STANDARD\r
TZOFFSETFROM:-0400\r
TZOFFSETTO:-0500\r
TZNAME:EST\r
DTSTART:19701101T020000\r
RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU\r
END:STANDARD\r
END:VTIMEZONE\r
`;
    }

    // Generate ICS content for a single course
    generateCourseICS(course, semesterStart, semesterEnd) {
        const timeInfo = this.parseCourseTime(course.time, course.days);
        if (!timeInfo) {
            throw new Error(`Could not parse time for course: ${course.name}`);
        }

        const startDate = this.calculateStartDate(semesterStart, timeInfo.days);
        const endDate = this.calculateEndDate(semesterEnd, timeInfo.days);
        
        const startDateTime = this.createDateTime(startDate, timeInfo.startTime);
        const endDateTime = this.createDateTime(startDate, timeInfo.endTime);

        let icsContent = '';
        
        // VCALENDAR header
        icsContent += 'BEGIN:VCALENDAR\r\n';
        icsContent += `VERSION:${this.version}\r\n`;
        icsContent += `PRODID:${this.prodId}\r\n`;
        icsContent += 'CALSCALE:GREGORIAN\r\n';
        icsContent += 'METHOD:PUBLISH\r\n';
        
        // Add timezone definition
        icsContent += this.getTimezoneComponent();
        
        // VEVENT for the course
        icsContent += 'BEGIN:VEVENT\r\n';
        icsContent += `UID:${this.generateUID(course.name)}\r\n`;
        icsContent += `DTSTART;TZID=${this.timezone}:${this.formatDateTime(startDateTime)}\r\n`;
        icsContent += `DTEND;TZID=${this.timezone}:${this.formatDateTime(endDateTime)}\r\n`;
        icsContent += `SUMMARY:${this.escapeText(course.name)}\r\n`;
        icsContent += `DESCRIPTION:${this.escapeText(this.createDescription(course))}\r\n`;
        icsContent += `LOCATION:${this.escapeText(course.location || '')}\r\n`;
        icsContent += `RRULE:FREQ=WEEKLY;BYDAY=${this.formatDays(timeInfo.days)};UNTIL=${this.formatDate(endDate)}\r\n`;
        icsContent += 'STATUS:CONFIRMED\r\n';
        icsContent += 'TRANSP:OPAQUE\r\n';
        icsContent += 'END:VEVENT\r\n';
        
        // VCALENDAR footer
        icsContent += 'END:VCALENDAR\r\n';
        
        return icsContent;
    }

    // Generate ICS content for multiple courses
    generateMultipleCoursesICS(courses, semesterStart, semesterEnd) {
        let icsContent = '';
        
        // VCALENDAR header
        icsContent += 'BEGIN:VCALENDAR\r\n';
        icsContent += `VERSION:${this.version}\r\n`;
        icsContent += `PRODID:${this.prodId}\r\n`;
        icsContent += 'CALSCALE:GREGORIAN\r\n';
        icsContent += 'METHOD:PUBLISH\r\n';
        
        // Add timezone definition (once for the whole calendar)
        icsContent += this.getTimezoneComponent();
        
        // Add each course as a VEVENT
        for (const course of courses) {
            try {
                // Parse time and generate VEVENT directly
                const timeInfo = this.parseCourseTime(course.time, course.days);
                if (!timeInfo) {
                    continue;
                }

                const startDate = this.calculateStartDate(semesterStart, timeInfo.days);
                const endDate = this.calculateEndDate(semesterEnd, timeInfo.days);
                
                const startDateTime = this.createDateTime(startDate, timeInfo.startTime);
                const endDateTime = this.createDateTime(startDate, timeInfo.endTime);

                // VEVENT for the course
                icsContent += 'BEGIN:VEVENT\r\n';
                icsContent += `UID:${this.generateUID(course.name)}\r\n`;
                icsContent += `DTSTART;TZID=${this.timezone}:${this.formatDateTime(startDateTime)}\r\n`;
                icsContent += `DTEND;TZID=${this.timezone}:${this.formatDateTime(endDateTime)}\r\n`;
                icsContent += `SUMMARY:${this.escapeText(course.name)}\r\n`;
                icsContent += `DESCRIPTION:${this.escapeText(this.createDescription(course))}\r\n`;
                icsContent += `LOCATION:${this.escapeText(course.location || '')}\r\n`;
                icsContent += `RRULE:FREQ=WEEKLY;BYDAY=${this.formatDays(timeInfo.days)};UNTIL=${this.formatDate(endDate)}\r\n`;
                icsContent += 'STATUS:CONFIRMED\r\n';
                icsContent += 'TRANSP:OPAQUE\r\n';
                icsContent += 'END:VEVENT\r\n';
            } catch (error) {
                // Skip courses that fail to generate
            }
        }
        
        // VCALENDAR footer
        icsContent += 'END:VCALENDAR\r\n';
        
        return icsContent;
    }

    // Download ICS file
    downloadICS(icsContent, filename = 'brown-schedule.ics') {
        const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    }

    // Parse course time (same as before)
    parseCourseTime(timeString, daysString) {
        if (!timeString || !daysString) {
            return null;
        }

        const dayMap = {
            'M': 1, 'T': 2, 'W': 3, 'R': 4, 'F': 5
        };
        
        const days = daysString.split('').map(day => dayMap[day]).filter(Boolean);
        
        const timeMatch = timeString.match(/(\d{1,2}):(\d{2})([AP]M)-(\d{1,2}):(\d{2})([AP]M)/i);
        if (!timeMatch) return null;

        let startHour = parseInt(timeMatch[1]);
        const startMinute = parseInt(timeMatch[2]);
        const startAMPM = timeMatch[3].toUpperCase();
        let endHour = parseInt(timeMatch[4]);
        const endMinute = parseInt(timeMatch[5]);
        const endAMPM = timeMatch[6].toUpperCase();

        if (startAMPM === 'PM' && startHour !== 12) startHour += 12;
        if (startAMPM === 'AM' && startHour === 12) startHour = 0;
        if (endAMPM === 'PM' && endHour !== 12) endHour += 12;
        if (endAMPM === 'AM' && endHour === 12) endHour = 0;

        return {
            days,
            startTime: { hour: startHour, minute: startMinute },
            endTime: { hour: endHour, minute: endMinute }
        };
    }

    // Helper methods
    parseLocalDate(dateString) {
        // Parse YYYY-MM-DD as local time, not UTC
        // new Date('2026-01-21') treats it as UTC midnight which shifts the day in local timezone
        const [year, month, day] = dateString.split('-').map(Number);
        return new Date(year, month - 1, day); // month is 0-indexed
    }

    calculateStartDate(semesterStart, days) {
        // Find the FIRST day from the course's meeting days that falls on or after semester start
        // e.g., MWF class starting Wed Jan 21 should start on Wed, not wait until Mon
        const start = this.parseLocalDate(semesterStart);
        const semesterStartDay = start.getDay(); // 0=Sun, 1=Mon, ..., 6=Sat
        
        let minDaysUntil = 7;
        for (const dayOfWeek of days) {
            const daysUntil = (dayOfWeek - semesterStartDay + 7) % 7;
            if (daysUntil < minDaysUntil) {
                minDaysUntil = daysUntil;
            }
        }
        
        start.setDate(start.getDate() + minDaysUntil);
        return start;
    }

    calculateEndDate(semesterEnd, days) {
        // Find the LAST day from the course's meeting days that falls on or before semester end
        // e.g., MWF class ending Fri Apr 24 should end on Fri, not earlier
        const end = this.parseLocalDate(semesterEnd);
        const semesterEndDay = end.getDay(); // 0=Sun, 1=Mon, ..., 6=Sat
        
        let minDaysBack = 7;
        for (const dayOfWeek of days) {
            const daysBack = (semesterEndDay - dayOfWeek + 7) % 7;
            if (daysBack < minDaysBack) {
                minDaysBack = daysBack;
            }
        }
        
        end.setDate(end.getDate() - minDaysBack);
        // Add one day because UNTIL is inclusive in RRULE
        end.setDate(end.getDate() + 1);
        return end;
    }

    createDateTime(date, time) {
        const dt = new Date(date);
        dt.setHours(time.hour, time.minute, 0, 0);
        return dt;
    }

    formatDateTime(dateTime) {
        // Format as local time without timezone conversion
        // Format: YYYYMMDDTHHmmss (no Z suffix means floating time)
        const year = dateTime.getFullYear();
        const month = String(dateTime.getMonth() + 1).padStart(2, '0');
        const day = String(dateTime.getDate()).padStart(2, '0');
        const hours = String(dateTime.getHours()).padStart(2, '0');
        const minutes = String(dateTime.getMinutes()).padStart(2, '0');
        const seconds = String(dateTime.getSeconds()).padStart(2, '0');
        
        return `${year}${month}${day}T${hours}${minutes}${seconds}`;
    }

    formatDate(date) {
        // Format as YYYYMMDD for UNTIL clause
        // When used with TZID, UNTIL should be in the same format
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        // Include end of day time to ensure the last occurrence is included
        return `${year}${month}${day}T235959`;
    }

    formatDays(days) {
        const dayMap = ['', 'MO', 'TU', 'WE', 'TH', 'FR'];
        return days.map(day => dayMap[day]).join(',');
    }

    generateUID(courseName) {
        // Use course name + timestamp + random string for uniqueness
        const random = Math.random().toString(36).substring(2, 8);
        const timestamp = Date.now();
        const safeName = courseName.replace(/[^a-zA-Z0-9]/g, '-').toLowerCase().substring(0, 30);
        return `brown-${safeName}-${timestamp}-${random}@brown.edu`;
    }

    createDescription(course) {
        let desc = 'Exported from Brown University CAB';
        if (course.instructor) desc = `Instructor: ${course.instructor}\n\n${desc}`;
        if (course.location) desc = `Location: ${course.location}\n${desc}`;
        return desc;
    }

    escapeText(text) {
        return text.replace(/[,;\\]/g, '\\$&').replace(/\n/g, '\\n');
    }
}

// Export for use in popup
if (typeof window !== 'undefined') {
    window.ICSExporter = ICSExporter;
}
