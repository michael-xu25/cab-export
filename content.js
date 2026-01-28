// Content script for Brown CAB Schedule Exporter
// Hybrid extraction: text-based primary, dynamic pixel calculation fallback

// Cache for SVG grid measurements (calculated once per page load)
let cachedGridMeasurements = null;

// Dynamically measure the SVG calendar grid dimensions
function measureSVGGrid() {
    if (cachedGridMeasurements) {
        return cachedGridMeasurements;
    }

    const measurements = {
        dayPositions: {}, // { 'Mon': x, 'Tue': x, ... }
        timePositions: {}, // { '8am': y, '9am': y, ... }
        columnWidth: 0,
        rowHeight: 0,
        startX: 0,
        startY: 0,
        startHour: 8, // Which hour startY corresponds to
        valid: false
    };

    try {
        // Find all text elements in the SVG
        const svgTexts = document.querySelectorAll('svg text, text');
        
        // Find day headers (Mon, Tue, Wed, Thu, Fri)
        const dayLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
        const dayElements = [];
        
        svgTexts.forEach(textEl => {
            const content = textEl.textContent.trim();
            if (dayLabels.includes(content)) {
                // Get the x position from the element or its parent transform
                let x = 0;
                const xAttr = textEl.getAttribute('x');
                if (xAttr) {
                    x = parseFloat(xAttr);
                } else {
                    // Check parent for transform
                    const parent = textEl.parentElement;
                    if (parent) {
                        const transform = parent.getAttribute('transform');
                        if (transform) {
                            const match = transform.match(/translate\(([^,]+)/);
                            if (match) x = parseFloat(match[1]);
                        }
                    }
                }
                if (x > 0) {
                    measurements.dayPositions[content] = x;
                    dayElements.push({ day: content, x });
                }
            }
        });

        // Find time labels (8am, 9am, 10am, etc.) - note: CAB uses "noon" not "12pm"
        const timeLabels = ['8am', '9am', '10am', '11am', 'noon', '12pm', '1pm', '2pm', '3pm', '4pm', '5pm'];
        const timeToHour = {'8am':8, '9am':9, '10am':10, '11am':11, 'noon':12, '12pm':12, '1pm':13, '2pm':14, '3pm':15, '4pm':16, '5pm':17};
        const timeElements = [];
        
        svgTexts.forEach(textEl => {
            const content = textEl.textContent.trim().toLowerCase();
            if (timeLabels.includes(content)) {
                let y = 0;
                const yAttr = textEl.getAttribute('y');
                if (yAttr) {
                    y = parseFloat(yAttr);
                } else {
                    const parent = textEl.parentElement;
                    if (parent) {
                        const transform = parent.getAttribute('transform');
                        if (transform) {
                            const match = transform.match(/translate\([^,]+,\s*([^)]+)\)/);
                            if (match) y = parseFloat(match[1]);
                        }
                    }
                }
                if (y >= 0) {
                    measurements.timePositions[content] = y;
                    timeElements.push({ time: content, y });
                }
            }
        });

        // Calculate column width from day positions
        if (dayElements.length >= 2) {
            dayElements.sort((a, b) => a.x - b.x);
            const gaps = [];
            for (let i = 1; i < dayElements.length; i++) {
                gaps.push(dayElements[i].x - dayElements[i - 1].x);
            }
            measurements.columnWidth = gaps.reduce((a, b) => a + b, 0) / gaps.length;
            measurements.startX = dayElements[0].x;
        }

        // Calculate row height from time positions
        if (timeElements.length >= 2) {
            timeElements.sort((a, b) => a.y - b.y);
            const gaps = [];
            for (let i = 1; i < timeElements.length; i++) {
                gaps.push(timeElements[i].y - timeElements[i - 1].y);
            }
            measurements.rowHeight = gaps.reduce((a, b) => a + b, 0) / gaps.length;
            measurements.startY = timeElements[0].y;
            // Store which hour startY corresponds to
            measurements.startHour = timeToHour[timeElements[0].time] || 8;
        }

        // Mark as valid if we have enough measurements
        measurements.valid = measurements.columnWidth > 0 && measurements.rowHeight > 0;

        if (measurements.valid) {
            cachedGridMeasurements = measurements;
        }
    } catch (e) {
        // Silent fail - will use text-based extraction
    }

    return measurements;
}

// Extract time and day from text content (Primary method)
function extractTimeFromText(textContent) {
    if (!textContent) return null;
    
    // Pattern 1: "MWF 2-2:50pm" or "TTh 10:30-11:50am"
    const pattern1 = /([MTWRF]+)\s+(\d{1,2}):?(\d{2})?\s*-\s*(\d{1,2}):(\d{2})\s*(am|pm)/i;
    let match = textContent.match(pattern1);
    
    if (match) {
        const [, days, startHr, startMin, endHr, endMin, ampm] = match;
        const start = startMin ? `${startHr}:${startMin}` : `${startHr}:00`;
        return {
            days: days.toUpperCase(),
            time: `${start}${ampm.toUpperCase()}-${endHr}:${endMin}${ampm.toUpperCase()}`
        };
    }
    
    // Pattern 2: "2:00PM-2:50PM" (time without days)
    const pattern2 = /(\d{1,2}):(\d{2})\s*(AM|PM)\s*-\s*(\d{1,2}):(\d{2})\s*(AM|PM)/i;
    match = textContent.match(pattern2);
    
    if (match) {
        const [, startHr, startMin, startAmpm, endHr, endMin, endAmpm] = match;
        return {
            days: null, // Will need to get from position
            time: `${startHr}:${startMin}${startAmpm.toUpperCase()}-${endHr}:${endMin}${endAmpm.toUpperCase()}`
        };
    }
    
    return null;
}

// Dynamically calculate grid dimensions from all course rects
function calculateGridFromRects() {
    const rects = document.querySelectorAll('rect');
    const xPositions = new Set();
    const rectData = [];
    
    rects.forEach(rect => {
        // Try direct attributes first
        let x = parseFloat(rect.getAttribute('x'));
        let y = parseFloat(rect.getAttribute('y'));
        let h = parseFloat(rect.getAttribute('height'));
        
        // If missing, try parent transform (like parseCourseElement does)
        if ((isNaN(x) || isNaN(y)) && rect.parentElement) {
            const transform = rect.parentElement.getAttribute('transform');
            if (transform) {
                const match = transform.match(/translate\(([^,]+),\s*([^)]+)\)/);
                if (match) {
                    if (isNaN(x)) x = parseFloat(match[1]);
                    if (isNaN(y)) y = parseFloat(match[2]);
                }
            }
        }
        
        if (!isNaN(x) && !isNaN(y) && !isNaN(h) && h > 10) {
            xPositions.add(Math.round(x)); // Round to avoid floating point issues
            rectData.push({ x, y, height: h });
        }
    });
    
    // Sort unique x positions to find day columns
    const sortedX = Array.from(xPositions).sort((a, b) => a - b);
    
    // Cluster nearby x-positions as the same column (within 20px = same day)
    const dayColumns = [];
    sortedX.forEach(x => {
        const existingCol = dayColumns.find(col => Math.abs(col - x) < 20);
        if (!existingCol) {
            dayColumns.push(x);
        }
    });
    dayColumns.sort((a, b) => a - b);
    
    // Calculate column width from gaps between DAY columns (not all x positions)
    let columnWidth = 0;
    if (dayColumns.length >= 2) {
        const gaps = [];
        for (let i = 1; i < dayColumns.length; i++) {
            gaps.push(dayColumns[i] - dayColumns[i - 1]);
        }
        columnWidth = gaps.reduce((a, b) => a + b, 0) / gaps.length;
    }
    
    // Find minimum height (typically a 50-min class) to calculate pixels per hour
    // 50 minutes = 5/6 hour, so rowHeight = minHeight / (5/6) = minHeight * 1.2
    const heights = rectData.map(r => r.height).filter(h => h > 20 && h < 100);
    const minHeight = heights.length > 0 ? Math.min(...heights) : 50;
    const rowHeight = minHeight * 1.2; // Convert 50-min class height to hourly height
    
    const startX = dayColumns.length > 0 ? dayColumns[0] : 0;
    
    // CAB grid: y=0 corresponds to 8am, with rowHeight ~50px per hour
    // y=0 → 8am, y=50 → 9am, y=100 → 10am, y=150 → 11am, y=200 → noon
    const minY = 0;
    
    return {
        columnWidth,
        rowHeight,
        startX,
        startY: minY, // Use actual minimum Y from rects, not 0
        baseHour: 8,
        dayColumns: dayColumns
    };
}

// Calculate time from SVG position (Fallback method)
function calculateTimeFromPosition(x, y, height, gridMeasurements) {
    // Use measured grid values, or dynamically calculate from rects
    let columnWidth, rowHeight, startX, baseHour, startY, dayPositions, dayColumns;
    let usedDynamicGrid = false;
    
    if (gridMeasurements && gridMeasurements.valid) {
        columnWidth = gridMeasurements.columnWidth;
        rowHeight = gridMeasurements.rowHeight;
        startX = gridMeasurements.startX;
        baseHour = gridMeasurements.startHour || 8;
        startY = gridMeasurements.startY;
        dayPositions = gridMeasurements.dayPositions;
        dayColumns = gridMeasurements.dayColumns || [];
        } else {
        // Dynamically calculate from the rects on the page
        usedDynamicGrid = true;
        const dynamicGrid = calculateGridFromRects();
        columnWidth = dynamicGrid.columnWidth;
        rowHeight = dynamicGrid.rowHeight;
        startX = dynamicGrid.startX;
        baseHour = dynamicGrid.baseHour;
        startY = dynamicGrid.startY;
        dayPositions = {};
        dayColumns = dynamicGrid.dayColumns || [];
    }
    
    // Validate we have usable values
    if (columnWidth <= 0 || rowHeight <= 0) {
        return null;
    }
    
    // Find which day column this x position falls into
    const dayMap = ['M', 'T', 'W', 'R', 'F'];
    const dayOrder = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
    
    let dayLetter = '?';
    let minDist = Infinity;
    
    // First try using measured day positions from text labels
    dayOrder.forEach((dayName, idx) => {
        const dayX = dayPositions[dayName];
        if (dayX !== undefined) {
            const dist = Math.abs(x - dayX);
            if (dist < minDist) {
                minDist = dist;
                dayLetter = dayMap[idx];
            }
        }
    });
    
    // If no day positions found, find nearest day column from dynamic grid
    if (dayLetter === '?' && dayColumns.length === 5) {
        // Find nearest day column
        let nearestIdx = 0;
        let nearestDist = Infinity;
        dayColumns.forEach((colX, idx) => {
            const dist = Math.abs(x - colX);
            if (dist < nearestDist) {
                nearestDist = dist;
                nearestIdx = idx;
            }
        });
        dayLetter = dayMap[nearestIdx] || '?';
    } else if (dayLetter === '?' && columnWidth > 0) {
        // Fallback: calculate index from column width
        const dayIndex = Math.round((x - startX) / columnWidth);
        dayLetter = dayMap[Math.max(0, Math.min(4, dayIndex))] || '?';
    }

    // Calculate time from y position
    // rowHeight = pixels per hour, startY = position of first time label (0 = 8am row)
    const hoursFromStart = (y - startY) / rowHeight;
    const startHours = baseHour + hoursFromStart;
    const durationHours = height / rowHeight;
    const endHours = startHours + durationHours;

    // Convert to time format (round to nearest 5 minutes to avoid floating point errors)
    const formatTime = (hours) => {
        let h = Math.floor(hours);
        let m = Math.round((hours - h) * 60);
        
        // Round to nearest 5 minutes to clean up floating point errors
        m = Math.round(m / 5) * 5;
        
        if (m === 60) {
            h += 1;
            m = 0;
        }
        
        const ampm = h >= 12 ? 'PM' : 'AM';
        const h12 = h > 12 ? h - 12 : (h === 0 ? 12 : h);
        return `${h12}:${m.toString().padStart(2, '0')}${ampm}`;
    };

    return {
        days: dayLetter,
        time: `${formatTime(startHours)}-${formatTime(endHours)}`
    };
}

// Parse individual course element
function parseCourseElement(element, rect = null) {
    const course = {
        name: '',
        time: '',
        location: '',
        instructor: '',
        days: '',
        credits: '',
        section: ''
    };
    
    const text = element.textContent.trim();
    
    // Extract text from SVG text elements
    const texts = element.querySelectorAll('text');
    const allText = Array.from(texts).map(t => t.textContent.trim()).join(' ');
    const combinedText = allText || text;

    // Extract course code, section, and title (e.g., "APMA 0260 S01 Introduction to...")
    const courseCodeMatch = combinedText.match(/([A-Z]{2,4})\s*(\d{4}[A-Z]?)\s*([A-Z]\d{2})?/);
    
    if (courseCodeMatch) {
        const [fullMatch, dept, number, section] = courseCodeMatch;
        course.section = section || '';
        course.name = `${dept} ${number}`;
        
        // Extract the course title (text after the course code and section)
        const titleMatch = combinedText.match(/[A-Z]{2,4}\s*\d{4}[A-Z]?\s*[A-Z]\d{2}\s*(.+)/);
        if (titleMatch && titleMatch[1]) {
            course.title = titleMatch[1].trim();
        }
    }

    // PRIMARY: Try text-based time extraction
    const textTimeInfo = extractTimeFromText(combinedText);
    
    if (textTimeInfo) {
        if (textTimeInfo.days) course.days = textTimeInfo.days;
        if (textTimeInfo.time) course.time = textTimeInfo.time;
    }

    // FALLBACK: If no time found from text, try position-based calculation
    if ((!course.time || !course.days) && rect) {
        const rectAttrs = {
            x: rect.getAttribute('x'),
            y: rect.getAttribute('y'),
            width: rect.getAttribute('width'),
            height: rect.getAttribute('height')
        };
        
        // Check parent for transform
        const parent = rect.parentElement;
        if (parent) {
            const transform = parent.getAttribute('transform');
        if (transform && (!rectAttrs.x || !rectAttrs.y)) {
            const translateMatch = transform.match(/translate\(([^,]+),\s*([^)]+)\)/);
            if (translateMatch) {
                    rectAttrs.x = rectAttrs.x || translateMatch[1];
                    rectAttrs.y = rectAttrs.y || translateMatch[2];
                }
            }
        }

        if (rectAttrs.x && rectAttrs.y && rectAttrs.height) {
            const x = parseFloat(rectAttrs.x);
            const y = parseFloat(rectAttrs.y);
            const height = parseFloat(rectAttrs.height);
            
            // Get dynamic grid measurements
            const gridMeasurements = measureSVGGrid();
            const posTimeInfo = calculateTimeFromPosition(x, y, height, gridMeasurements);

            if (posTimeInfo) {
                if (!course.days) course.days = posTimeInfo.days;
                if (!course.time) course.time = posTimeInfo.time;
            }
        }
    }
    
    // Only return course if we have meaningful data
    if (course.name && course.name.length > 3) {
        return course;
    }
    
    return null;
}

// Main extraction function
function extractCourseData() {
    const courses = [];
    
    // Reset grid measurements cache for fresh calculation
    cachedGridMeasurements = null;

    // Strategy 1: Look for SVG rect elements with course codes
    const rects = document.querySelectorAll('rect');
    const courseRects = Array.from(rects).filter(rect => {
        try {
            const parent = rect.parentElement;
            if (!parent) return false;
            
            const texts = parent.querySelectorAll('text');
            return Array.from(texts).some(text => {
                const content = text.textContent || '';
                return /[A-Z]{2,4}\s*\d{4}/.test(content);
            });
        } catch (e) {
            return false;
        }
    });

    if (courseRects.length > 0) {
        courseRects.forEach(rect => {
            try {
                const course = parseCourseElement(rect.parentElement, rect);
                if (course && course.name) {
                    courses.push(course);
                }
            } catch (e) {
                // Skip this element
            }
        });
    }

    // Strategy 2: Look for elements with course codes if Strategy 1 found nothing
    if (courses.length === 0) {
        const allElements = document.querySelectorAll('*');
        const courseElements = Array.from(allElements).filter(el => {
            const text = el.textContent || '';
            return /[A-Z]{2,4}\s*\d{4}\s*[A-Z]\d{2}/.test(text) && 
                   text.length < 100 && 
                   text.length > 5;
        });

        courseElements.forEach(el => {
            try {
                const course = parseCourseElement(el, null);
                if (course && course.name) {
                    courses.push(course);
                }
            } catch (e) {
                // Skip this element
            }
        });
    }

    // Strategy 3: Text-based fallback extraction
    if (courses.length === 0) {
        const textCourses = extractFromTextContent();
        courses.push(...textCourses);
    }

    // Group by course code AND section type (S = lecture, C = section/conference)
    // This keeps "CSCI 0200 S01" separate from "CSCI 0200 C07"
    const groupedCourses = {};
    courses.forEach(course => {
        // Include section in key to keep lectures and sections separate
        const isSection = course.section && course.section.startsWith('C');
        const sectionType = isSection ? 'section' : 'lecture';
        const key = `${course.name}-${sectionType}-${course.section || ''}`;
        
        if (!groupedCourses[key]) {
            groupedCourses[key] = { ...course };
            // Format name based on section type:
            // - Lectures (S classes): "ENGN 0120" (just course code)
            // - Sections (C classes): "ENGN 0120 Section"
            if (isSection) {
                groupedCourses[key].name = `${course.name} Section`;
            }
            // For lectures, course.name is already just the code (e.g., "ENGN 0120")
        } else {
            // Merge days for same course+section meeting on multiple days
            if (course.days && !groupedCourses[key].days.includes(course.days)) {
                groupedCourses[key].days += course.days;
            }
        }
    });

    return Object.values(groupedCourses);
}

// Fallback: extract from text content
function extractFromTextContent() {
    const courses = [];
    const text = document.body.textContent;
    
    const coursePatterns = [
        /([A-Z]{2,4}\s*\d{3,4}[A-Z]?)\s*[-–]\s*([^0-9]+?)(?:\s+([MTWRF]+)\s+(\d{1,2}:\d{2}[AP]M[^0-9]*\d{1,2}:\d{2}[AP]M)?)/gi,
        /([A-Z]{2,4}\s*\d{3,4}[A-Z]?)\s*([^0-9]+?)(?:\s+([MTWRF]+)\s+(\d{1,2}:\d{2}[AP]M[^0-9]*\d{1,2}:\d{2}[AP]M)?)/gi
    ];
    
    for (const pattern of coursePatterns) {
        let match;
        while ((match = pattern.exec(text)) !== null) {
            if (match[1] && match[2]) {
                courses.push({
                    name: `${match[1]} - ${match[2].trim()}`,
                    time: match[4] || '',
                    days: match[3] || '',
                    location: '',
                    instructor: '',
                    credits: ''
                });
            }
        }
    }
    
    return courses;
}

// Check if we're on the schedule/calendar page
function isOnSchedulePage() {
    try {
        const bodyText = document.body.textContent;
        
        // Check for calendar-specific time patterns (CAB uses "noon" not "12pm")
        const hasTimePattern = bodyText.includes('8am') && bodyText.includes('9am') && 
                              bodyText.includes('10am') && bodyText.includes('11am') &&
                              (bodyText.includes('noon') || bodyText.includes('12pm')) && 
                              bodyText.includes('1pm') &&
                              bodyText.includes('2pm') && bodyText.includes('3pm') &&
                              bodyText.includes('4pm') && bodyText.includes('5pm');
        
        // Check for day headers
        const hasDayHeaders = bodyText.includes('Mon') && 
                             bodyText.includes('Tue') && 
                             bodyText.includes('Wed') &&
                             bodyText.includes('Thu') &&
                             bodyText.includes('Fri');
        
        return hasTimePattern && hasDayHeaders;
    } catch (error) {
        return false;
    }
}

// Listen for messages from popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'extractCourses') {
        try {
            if (!isOnSchedulePage()) {
                sendResponse({ 
                    courses: [], 
                    error: 'Not on Calendar page. Please click the calendar icon in CAB to view your weekly schedule.' 
                });
                return true;
            }
            
            const courses = extractCourseData();
            sendResponse({ courses: courses });
        } catch (error) {
            sendResponse({ courses: [], error: error.message });
        }
        return true;
    } else if (request.action === 'runExtraction') {
        try {
            if (isOnSchedulePage()) {
                const courses = extractCourseData();
                sendResponse({ success: true, courses: courses });
            } else {
                sendResponse({ success: false, error: 'Not on calendar page' });
            }
        } catch (error) {
            sendResponse({ success: false, error: error.message });
        }
        return true;
    }
    
    return false;
});
