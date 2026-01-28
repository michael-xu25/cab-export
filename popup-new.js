// Popup script for the Brown CAB Schedule Exporter

// Initialize ICS Exporter
const icsExporter = new ICSExporter();

// Semester presets
const SEMESTER_PRESETS = {
    'spring2026': { start: '2026-01-21', end: '2026-04-24', name: 'Spring 2026' },
    'fall2026': { start: '2026-09-02', end: '2026-12-04', name: 'Fall 2026' },
    'spring2027': { start: '2027-01-20', end: '2027-04-23', name: 'Spring 2027' }
};

// Auto-detect current semester based on date
function detectCurrentSemester() {
    // Default to Spring 2026 for current use
    return 'spring2026';
}

// Get semester dates (from preset or custom)
function getSemesterDates() {
    const select = document.getElementById('semester-select');
    const selectedValue = select.value;
    
    if (selectedValue === 'custom') {
        const startInput = document.getElementById('semester-start');
        const endInput = document.getElementById('semester-end');
        return {
            start: startInput.value,
            end: endInput.value
        };
    }
    
    const preset = SEMESTER_PRESETS[selectedValue];
    if (preset) {
        return { start: preset.start, end: preset.end };
    }
    
    // Default fallback (Spring 2026)
    return { start: '2026-01-21', end: '2026-04-24' };
}

// DOM elements
let statusEl;
let coursesPreviewEl;
let coursesListEl;
let exportBtnEl;
let successSectionEl;
let semesterSelectEl;
let customDatesEl;
let backBtnEl;
let openGcalBtnEl;

// State
let courses = [];

// Initialize popup
document.addEventListener('DOMContentLoaded', async () => {
    // Get DOM elements
    statusEl = document.getElementById('status');
    coursesPreviewEl = document.getElementById('courses-preview');
    coursesListEl = document.getElementById('courses-list');
    exportBtnEl = document.getElementById('export-btn');
    successSectionEl = document.getElementById('success-section');
    semesterSelectEl = document.getElementById('semester-select');
    customDatesEl = document.getElementById('custom-dates');
    backBtnEl = document.getElementById('back-btn');
    openGcalBtnEl = document.getElementById('open-gcal-btn');
    
    if (!statusEl || !coursesPreviewEl || !coursesListEl || !exportBtnEl) {
        console.error('Required DOM elements not found');
        return;
    }
    
    // Auto-select current semester
    const currentSemester = detectCurrentSemester();
    if (semesterSelectEl && SEMESTER_PRESETS[currentSemester]) {
        semesterSelectEl.value = currentSemester;
    }
    
    // Check if we're on CAB website
    await checkCurrentTab();
    
    // Set up event listeners
    setupEventListeners();
});

// Check current tab and extract courses if on CAB
async function checkCurrentTab() {
    try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        
        if (tab.url && tab.url.includes('cab.brown.edu')) {
            await extractCoursesFromTab(tab.id);
        } else {
            showStatus('Please navigate to cab.brown.edu to export your schedule.', 'warning');
        }
    } catch (error) {
        showStatus('Error checking current tab. Please refresh and try again.', 'error');
    }
}

// Extract courses from the current tab
async function extractCoursesFromTab(tabId) {
    try {
        showStatus('Extracting course data...', 'loading');
        
        // Trigger extraction
        try {
            await chrome.tabs.sendMessage(tabId, { action: 'runExtraction' });
        } catch (e) {
            // Content script may not be ready yet
        }
        
        // Add timeout
        const timeoutPromise = new Promise((_, reject) => 
            setTimeout(() => reject(new Error('Extraction timeout')), 10000)
        );
        
        const extractionPromise = chrome.tabs.sendMessage(tabId, { action: 'extractCourses' });
        const response = await Promise.race([extractionPromise, timeoutPromise]);
        
        if (response && response.courses !== undefined) {
            courses = response.courses || [];
            
            if (courses.length > 0) {
                showCoursesPreview();
            } else if (response.error && response.error.includes('Not on Calendar page')) {
                showStatus('Click the calendar icon 📅 in CAB to view your weekly schedule, then try again.', 'warning');
            } else {
                showStatus('No courses found. Make sure your schedule is visible on the calendar page.', 'warning');
            }
        } else {
            showStatus('Could not extract course data. Make sure your schedule is visible.', 'error');
        }
    } catch (error) {
        if (error.message === 'Extraction timeout') {
            showStatus('Extraction timed out. The page might still be loading.', 'error');
        } else {
            showStatus('Error extracting courses. Please refresh and try again.', 'error');
        }
    }
}

// Sanitize text to prevent XSS
function sanitize(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// Show courses preview
function showCoursesPreview() {
    statusEl.style.display = 'none';
    coursesPreviewEl.style.display = 'block';
    successSectionEl.style.display = 'none';
    
    coursesListEl.innerHTML = '';
    courses.forEach(course => {
        const courseEl = document.createElement('div');
        courseEl.className = 'course-item';
        
        // Build HTML safely with sanitized content
        const nameDiv = document.createElement('div');
        nameDiv.className = 'course-name';
        nameDiv.textContent = course.name || 'Unknown Course';
        
        const detailsDiv = document.createElement('div');
        detailsDiv.className = 'course-details';
        
        if (course.time) {
            const chip = document.createElement('span');
            chip.className = 'detail-chip';
            chip.textContent = `⏰ ${course.time}`;
            detailsDiv.appendChild(chip);
        }
        if (course.days) {
            const chip = document.createElement('span');
            chip.className = 'detail-chip';
            chip.textContent = `📅 ${course.days}`;
            detailsDiv.appendChild(chip);
        }
        if (course.location) {
            const chip = document.createElement('span');
            chip.className = 'detail-chip';
            chip.textContent = `📍 ${course.location}`;
            detailsDiv.appendChild(chip);
        }
        
        courseEl.appendChild(nameDiv);
        courseEl.appendChild(detailsDiv);
        coursesListEl.appendChild(courseEl);
    });
}

// Show status message
function showStatus(message, type = 'info') {
    if (!statusEl) return;
    
    statusEl.style.display = 'flex';
    coursesPreviewEl.style.display = 'none';
    successSectionEl.style.display = 'none';
    
    const statusText = statusEl.querySelector('.status-text');
    const statusIcon = statusEl.querySelector('.status-icon');
    
    if (statusText) statusText.textContent = message;
    
    if (statusIcon) {
        switch (type) {
            case 'loading':
                statusIcon.innerHTML = '<div class="loading"></div>';
                break;
            case 'warning':
                statusIcon.textContent = '⚠️';
                break;
            case 'error':
                statusIcon.textContent = '❌';
                break;
            case 'success':
                statusIcon.textContent = '✅';
                break;
            default:
                statusIcon.textContent = 'ℹ️';
        }
    }
}

// Set up event listeners
function setupEventListeners() {
    // Export button
    exportBtnEl.addEventListener('click', async () => {
        await exportToICS();
    });
    
    // Semester select
    if (semesterSelectEl) {
        semesterSelectEl.addEventListener('change', (e) => {
            if (customDatesEl) {
                customDatesEl.style.display = e.target.value === 'custom' ? 'flex' : 'none';
            }
        });
    }
    
    // Back button
    if (backBtnEl) {
        backBtnEl.addEventListener('click', () => {
            showCoursesPreview();
        });
    }
    
    // Open Google Calendar button
    if (openGcalBtnEl) {
        openGcalBtnEl.addEventListener('click', () => {
            // Open Google Calendar's import/export settings page
            chrome.tabs.create({ 
                url: 'https://calendar.google.com/calendar/r/settings/export' 
            });
        });
    }
}

// Export courses to ICS file
async function exportToICS() {
    try {
        exportBtnEl.disabled = true;
        exportBtnEl.textContent = '⏳ Generating...';
        
        showStatus('Generating calendar file...', 'loading');
        
        const { start, end } = getSemesterDates();
        
        if (!start || !end) {
            showStatus('Please select valid semester dates.', 'error');
            exportBtnEl.disabled = false;
            exportBtnEl.textContent = '📥 Download Calendar File (.ics)';
            return;
        }
        
        // Generate ICS content
        const icsContent = icsExporter.generateMultipleCoursesICS(courses, start, end);
        
        // Create filename
        const dateStr = new Date().toISOString().split('T')[0];
        const filename = `brown-schedule-${dateStr}.ics`;
        
        // Download
        icsExporter.downloadICS(icsContent, filename);
        
        // Show success
        showSuccess();
        
    } catch (error) {
        showStatus(`Export failed: ${error.message}`, 'error');
        exportBtnEl.disabled = false;
        exportBtnEl.textContent = '📥 Download Calendar File (.ics)';
    }
}

// Show success message
function showSuccess() {
    statusEl.style.display = 'none';
    coursesPreviewEl.style.display = 'none';
    successSectionEl.style.display = 'block';
    
    exportBtnEl.disabled = false;
    exportBtnEl.textContent = '📥 Download Calendar File (.ics)';
}
