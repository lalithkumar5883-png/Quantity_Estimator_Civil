// ============================================================================
// GLOBAL STATE & CONFIGURATION
// ============================================================================

const AppState = {
    project: {
        name: 'New Project',
        clientName: '',
        location: '',
        createdDate: new Date().toISOString()
    },
    rooms: [],
    estimationResults: null,
    ocrResults: {
        text: '',
        dimensions: []
    },
    materialRates: {
        cement_per_bag: 350,
        sand_per_m3: 1500,
        aggregate_per_m3: 1800,
        brick_per_unit: 8,
        steel_per_kg: 70,
        currency: 'INR'
    }
};

const CONCRETE_GRADES = {
    M15: { name: 'M15', mixRatio: [1, 2, 4], waterCementRatio: 0.60, strengthMpa: 15 },
    M20: { name: 'M20', mixRatio: [1, 1.5, 3], waterCementRatio: 0.55, strengthMpa: 20 },
    M25: { name: 'M25', mixRatio: [1, 1, 2], waterCementRatio: 0.50, strengthMpa: 25 },
    M30: { name: 'M30', mixRatio: [1, 0.75, 1.5], waterCementRatio: 0.45, strengthMpa: 30 }
};

const BRICK_TYPES = {
    standard: { name: 'Standard', lengthMm: 230, widthMm: 110, heightMm: 75, bricksPerM3: 500 },
    modular: { name: 'Modular', lengthMm: 190, widthMm: 90, heightMm: 90, bricksPerM3: 588 },
    jumbo: { name: 'Jumbo', lengthMm: 230, widthMm: 110, heightMm: 150, bricksPerM3: 250 }
};

const UNIT_CONVERSIONS = {
    mm: 0.001,
    cm: 0.01,
    m: 1.0,
    ft: 0.3048,
    "'": 0.3048,
    "′": 0.3048,
    'in': 0.0254,
    '"': 0.0254,
    '″': 0.0254
};

// Chart instances
let roomAreaChart = null;
let roomTypeChart = null;
let materialsChart = null;
let costPieChart = null;

// ============================================================================
// INITIALIZATION
// ============================================================================

document.addEventListener('DOMContentLoaded', () => {
    initializeApp();
});

function initializeApp() {
    // Set current date
    document.getElementById('current-date').textContent = new Date().toLocaleDateString('en-US', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric'
    });
    
    // Initialize room label counter
    updateRoomLabelPlaceholder();
    
    // Setup tab navigation
    setupTabNavigation();
    setupSubTabNavigation();
    
    // Setup file upload
    setupFileUpload();
    
    // Load saved state from localStorage
    loadFromLocalStorage();
    
    // Update UI
    updateRoomList();
    updateEstimationTab();
}

function setupTabNavigation() {
    const tabBtns = document.querySelectorAll('.tab-btn');
    const tabContents = document.querySelectorAll('.tab-content');
    
    tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const tabId = btn.dataset.tab;
            
            // Remove active from all
            tabBtns.forEach(b => b.classList.remove('active'));
            tabContents.forEach(c => c.classList.remove('active'));
            
            // Add active to clicked
            btn.classList.add('active');
            document.getElementById(tabId).classList.add('active');
            
            // Update specific tabs
            if (tabId === 'analytics') {
                updateAnalytics();
            }
        });
    });
}

function setupSubTabNavigation() {
    const subTabBtns = document.querySelectorAll('.sub-tab-btn');
    const subTabContents = document.querySelectorAll('.sub-tab-content');
    
    subTabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const tabId = btn.dataset.subtab;
            
            subTabBtns.forEach(b => b.classList.remove('active'));
            subTabContents.forEach(c => c.classList.remove('active'));
            
            btn.classList.add('active');
            document.getElementById(tabId).classList.add('active');
        });
    });
}

function setupFileUpload() {
    const uploadArea = document.getElementById('upload-area');
    const fileInput = document.getElementById('floor-plan-input');
    const previewImage = document.getElementById('preview-image');
    const placeholder = document.getElementById('upload-placeholder');
    
    // Click to upload
    uploadArea.addEventListener('click', () => fileInput.click());
    
    // Drag and drop
    uploadArea.addEventListener('dragover', (e) => {
        e.preventDefault();
        uploadArea.classList.add('drag-over');
    });
    
    uploadArea.addEventListener('dragleave', () => {
        uploadArea.classList.remove('drag-over');
    });
    
    uploadArea.addEventListener('drop', (e) => {
        e.preventDefault();
        uploadArea.classList.remove('drag-over');
        
        const files = e.dataTransfer.files;
        if (files.length > 0) {
            handleImageUpload(files[0]);
        }
    });
    
    // File input change
    fileInput.addEventListener('change', (e) => {
        if (e.target.files.length > 0) {
            handleImageUpload(e.target.files[0]);
        }
    });
}

function handleImageUpload(file) {
    if (!file.type.startsWith('image/')) {
        showToast('Please upload an image file', 'error');
        return;
    }
    
    const reader = new FileReader();
    reader.onload = (e) => {
        const previewImage = document.getElementById('preview-image');
        const placeholder = document.getElementById('upload-placeholder');
        
        previewImage.src = e.target.result;
        previewImage.classList.remove('hidden');
        placeholder.classList.add('hidden');
    };
    reader.readAsDataURL(file);
}

// ============================================================================
// OCR & DIMENSION EXTRACTION - IMPROVED VERSION
// ============================================================================

async function extractDimensions() {
    const previewImage = document.getElementById('preview-image');
    
    if (!previewImage.src || previewImage.classList.contains('hidden')) {
        showToast('Please upload an image first', 'warning');
        return;
    }
    
    const extractBtn = document.getElementById('extract-btn');
    const progressContainer = document.getElementById('ocr-progress');
    const progressFill = document.getElementById('progress-fill');
    const progressText = document.getElementById('progress-text');
    
    extractBtn.disabled = true;
    progressContainer.classList.remove('hidden');
    
    try {
        // Initialize Tesseract
        progressText.textContent = 'Initializing OCR engine...';
        progressFill.style.width = '10%';
        
        const result = await Tesseract.recognize(
            previewImage.src,
            'eng',
            {
                logger: (m) => {
                    if (m.status === 'recognizing text') {
                        const progress = Math.round(m.progress * 80) + 10;
                        progressFill.style.width = `${progress}%`;
                        progressText.textContent = `Processing: ${progress}%`;
                    }
                }
            }
        );
        
        progressFill.style.width = '90%';
        progressText.textContent = 'Extracting dimensions...';
        
        // Clean OCR text
        const cleanedText = cleanOcrText(result.data.text);
        
        // Extract dimensions with improved patterns
        const dimensions = extractDimensionsFromText(cleanedText);
        
        // Detect scale
        const scaleInfo = detectScale(cleanedText);
        
        // Store results
        AppState.ocrResults = {
            text: cleanedText,
            dimensions: dimensions,
            scale: scaleInfo
        };
        
        progressFill.style.width = '100%';
        progressText.textContent = 'Complete!';
        
        // Update UI
        displayOcrResults();
        
        showToast(`Found ${dimensions.length} dimension(s)`, 'success');
        
    } catch (error) {
        console.error('OCR Error:', error);
        showToast('OCR processing failed. Please try again.', 'error');
    } finally {
        extractBtn.disabled = false;
        setTimeout(() => {
            progressContainer.classList.add('hidden');
            progressFill.style.width = '0%';
        }, 1500);
    }
}

function cleanOcrText(text) {
    const replacements = {
        "'": "'",
        "'": "'",
        "°": "'",
        "″": '"',
        "′": "'",
        "×": "x",
        "X": "x",
        "—": "-",
        "–": "-",
        "\n\n": "\n",
        "  ": " "
    };
    
    let cleaned = text;
    for (const [key, value] of Object.entries(replacements)) {
        cleaned = cleaned.split(key).join(value);
    }
    
    return cleaned.trim();
}

function extractDimensionsFromText(text) {
    const dimensions = [];
    const defaultUnit = document.getElementById('default-unit').value;
    const minDim = parseFloat(document.getElementById('min-dimension').value) || 0.5;
    const maxDim = parseFloat(document.getElementById('max-dimension').value) || 100;
    
    // Comprehensive dimension patterns
    const patterns = [
        // Standard dimension patterns with various separators
        /(\d+(?:\.\d+)?)\s*[xX×]\s*(\d+(?:\.\d+)?)\s*(m|mm|cm|ft|'|′|"|″)?/g,
        
        // Dimension with units on both sides: 4.5m x 3.2m
        /(\d+(?:\.\d+)?)\s*(m|mm|cm|ft|'|′)\s*[xX×]\s*(\d+(?:\.\d+)?)\s*(m|mm|cm|ft|'|′)?/g,
        
        // Feet and inches: 12'6" x 10'3" or 12'-6" x 10'-3"
        /(\d+)\s*['′]\s*-?\s*(\d+)?\s*["″]?\s*[xX×]\s*(\d+)\s*['′]\s*-?\s*(\d+)?\s*["″]?/g,
        
        // Room label with dimensions: Room 1: 4.5 x 3.2
        /(?:room|bedroom|kitchen|bathroom|living|dining|hall|store|study)\s*\d*\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*[xX×]\s*(\d+(?:\.\d+)?)/gi,
        
        // Labeled dimensions: L=4.5, W=3.2 or Length: 4.5m, Width: 3.2m
        /(?:l(?:ength)?|len)\s*[=:\-]?\s*(\d+(?:\.\d+)?)\s*(m|mm|cm|ft|'|′)?.*?(?:w(?:idth)?|wid|b(?:readth)?)\s*[=:\-]?\s*(\d+(?:\.\d+)?)\s*(m|mm|cm|ft|'|′)?/gi,
        
        // Dimensions with 'by': 4.5 by 3.2 or 4.5m by 3.2m
        /(\d+(?:\.\d+)?)\s*(m|mm|cm|ft|'|′)?\s*by\s*(\d+(?:\.\d+)?)\s*(m|mm|cm|ft|'|′)?/gi,
        
        // Dimension range: 4500 x 3200 (likely mm)
        /(\d{3,5})\s*[xX×]\s*(\d{3,5})/g,
        
        // Single dimension pairs on same line separated by comma or semicolon
        /(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)/g,
        
        // Parenthetical dimensions: (4.5 x 3.2) or (4.5m x 3.2m)
        /\(\s*(\d+(?:\.\d+)?)\s*(m|mm|cm|ft|'|′)?\s*[xX×]\s*(\d+(?:\.\d+)?)\s*(m|mm|cm|ft|'|′)?\s*\)/g,
        
        // Area with dimensions mention: Area 15 sqm (5 x 3)
        /(\d+(?:\.\d+)?)\s*[xX×]\s*(\d+(?:\.\d+)?)\s*(?:sqm?|m2|m²|sq\.?\s*m)/gi,
        
        // Decimal dimensions common in architectural plans
        /(\d+\.\d{1,2})\s*[xX×]\s*(\d+\.\d{1,2})/g,
        
        // Feet only: 15' x 12' or 15ft x 12ft
        /(\d+(?:\.\d+)?)\s*(?:ft|feet|'|′)\s*[xX×]\s*(\d+(?:\.\d+)?)\s*(?:ft|feet|'|′)?/gi,
        
        // Meters only with spacing: 4.5 m x 3.2 m
        /(\d+(?:\.\d+)?)\s+m\s*[xX×]\s*(\d+(?:\.\d+)?)\s+m/gi,
        
        // Just numbers with clear pattern (architectural style)
        /\b(\d+(?:\.\d)?)\s*[xX×]\s*(\d+(?:\.\d)?)\b/g
    ];
    
    const seen = new Set();
    
    for (const pattern of patterns) {
        let match;
        pattern.lastIndex = 0; // Reset regex state
        
        while ((match = pattern.exec(text)) !== null) {
            let val1, val2, unit1, unit2;
            
            // Handle different match group structures based on pattern
            if (match.length >= 5 && match[3] && isNaN(parseFloat(match[3]))) {
                // Pattern with units in middle: 4.5m x 3.2m
                val1 = parseFloat(match[1]);
                unit1 = match[2] || defaultUnit;
                val2 = parseFloat(match[3]);
                unit2 = match[4] || unit1;
            } else if (match.length >= 5 && match[2] && match[4]) {
                // Feet and inches pattern
                const feet1 = parseFloat(match[1]) || 0;
                const inches1 = parseFloat(match[2]) || 0;
                const feet2 = parseFloat(match[3]) || 0;
                const inches2 = parseFloat(match[4]) || 0;
                
                val1 = feet1 + (inches1 / 12);
                val2 = feet2 + (inches2 / 12);
                unit1 = unit2 = 'ft';
            } else {
                // Standard pattern
                val1 = parseFloat(match[1]);
                val2 = parseFloat(match[2]);
                unit1 = match[3] || detectUnitFromContext(text, match.index) || defaultUnit;
                unit2 = unit1;
            }
            
            if (isNaN(val1) || isNaN(val2)) continue;
            
            // Auto-detect unit for large numbers (likely mm)
            if (val1 > 100 && val2 > 100 && unit1 === 'm') {
                unit1 = unit2 = 'mm';
            }
            
            // Convert to meters
            const factor1 = UNIT_CONVERSIONS[unit1] || UNIT_CONVERSIONS[defaultUnit] || 1;
            const factor2 = UNIT_CONVERSIONS[unit2] || factor1;
            
            let lengthM = val1 * factor1;
            let widthM = val2 * factor2;
            
            // Ensure length >= width for consistency
            if (widthM > lengthM) {
                [lengthM, widthM] = [widthM, lengthM];
            }
            
            // Filter unrealistic dimensions
            if (lengthM < minDim || lengthM > maxDim || widthM < minDim || widthM > maxDim) {
                continue;
            }
            
            // Create unique key to avoid duplicates
            const key = `${lengthM.toFixed(2)}_${widthM.toFixed(2)}`;
            if (seen.has(key)) continue;
            seen.add(key);
            
            dimensions.push({
                raw: match[0].trim(),
                length_m: Math.round(lengthM * 1000) / 1000,
                width_m: Math.round(widthM * 1000) / 1000,
                area_m2: Math.round(lengthM * widthM * 1000) / 1000,
                unit_detected: unit1,
                confidence: determineConfidence(match[0], unit1, defaultUnit)
            });
        }
    }
    
    // Sort by area (largest first)
    dimensions.sort((a, b) => b.area_m2 - a.area_m2);
    
    return dimensions;
}

function detectUnitFromContext(text, position) {
    // Look at surrounding text to detect units
    const window = text.substring(Math.max(0, position - 20), position + 50).toLowerCase();
    
    if (window.includes('meter') || window.includes('metre') || /\bm\b/.test(window)) {
        return 'm';
    }
    if (window.includes('feet') || window.includes('foot') || window.includes("'") || window.includes('ft')) {
        return 'ft';
    }
    if (window.includes('cm') || window.includes('centimeter')) {
        return 'cm';
    }
    if (window.includes('mm') || window.includes('millimeter')) {
        return 'mm';
    }
    
    return null;
}

function determineConfidence(rawMatch, detectedUnit, defaultUnit) {
    // Higher confidence if unit was explicitly found
    if (detectedUnit !== defaultUnit && UNIT_CONVERSIONS[detectedUnit]) {
        return 'high';
    }
    // Medium confidence for standard patterns
    if (/\d+\.\d+/.test(rawMatch)) {
        return 'medium';
    }
    return 'low';
}

function detectScale(text) {
    const scalePatterns = [
        /1\s*:\s*(\d+)/i,
        /scale\s*[=:]\s*1\s*:\s*(\d+)/i,
        /(\d+)\s*mm\s*=\s*(\d+)\s*m/i
    ];
    
    for (const pattern of scalePatterns) {
        const match = text.match(pattern);
        if (match) {
            return {
                value: parseFloat(match[1]),
                raw: match[0]
            };
        }
    }
    
    return null;
}

function displayOcrResults() {
    const { text, dimensions, scale } = AppState.ocrResults;
    
    // Display scale info
    const scaleInfo = document.getElementById('scale-info');
    if (scale) {
        scaleInfo.textContent = `📐 Detected Scale: ${scale.raw}`;
        scaleInfo.classList.remove('hidden');
    } else {
        scaleInfo.classList.add('hidden');
    }
    
    // Display OCR text
    document.getElementById('ocr-text').value = text;
    
    // Display dimensions
    const dimensionsList = document.getElementById('dimensions-list');
    
    if (dimensions.length === 0) {
        dimensionsList.innerHTML = `
            <div class="alert alert-warning">
                No dimensions detected. Try adjusting OCR settings or add rooms manually.
            </div>
        `;
        return;
    }
    
    dimensionsList.innerHTML = `
        <p style="margin-bottom: 1rem; font-weight: 600;">Detected Dimensions:</p>
        ${dimensions.map((dim, index) => `
            <div class="dimension-item">
                <div class="dimension-info">
                    <span class="dimension-raw">📏 ${dim.raw}</span>
                    <span class="dimension-values">${dim.length_m}m × ${dim.width_m}m</span>
                    <span class="dimension-area">${dim.area_m2} m²</span>
                    <span class="badge badge-${dim.confidence}">${dim.confidence}</span>
                </div>
                <button class="btn btn-primary btn-small" onclick="addDimensionAsRoom(${index})">
                    ➕ Add
                </button>
            </div>
        `).join('')}
    `;
}

function addDimensionAsRoom(index) {
    const dim = AppState.ocrResults.dimensions[index];
    if (!dim) return;
    
    const room = {
        id: `room_${Date.now()}_${index}`,
        label: `Room ${AppState.rooms.length + 1}`,
        length_m: dim.length_m,
        width_m: dim.width_m,
        height_m: 3.0,
        room_type: 'Other'
    };
    
    AppState.rooms.push(room);
    updateRoomList();
    updateEstimationTab();
    saveToLocalStorage();
    
    showToast(`Added ${room.label}: ${dim.length_m}m × ${dim.width_m}m`, 'success');
}
// ============================================================================
// ROOM MANAGEMENT
// ============================================================================

function addRoom(event) {
    event.preventDefault();
    
    const room = {
        id: `room_${Date.now()}`,
        label: document.getElementById('room-label').value.trim(),
        length_m: parseFloat(document.getElementById('room-length').value),
        width_m: parseFloat(document.getElementById('room-width').value),
        height_m: parseFloat(document.getElementById('room-height').value),
        room_type: document.getElementById('room-type').value
    };
    
    if (!room.label) {
        showToast('Please enter a room label', 'warning');
        return;
    }
    
    AppState.rooms.push(room);
    updateRoomList();
    updateEstimationTab();
    saveToLocalStorage();
    
    // Reset form and update placeholder
    document.getElementById('add-room-form').reset();
    updateRoomLabelPlaceholder();
    
    showToast(`Added ${room.label}`, 'success');
}

function updateRoomLabelPlaceholder() {
    document.getElementById('room-label').value = `Room ${AppState.rooms.length + 1}`;
}

function importRoomsCSV() {
    const csvInput = document.getElementById('csv-input').value.trim();
    
    if (!csvInput) {
        showToast('Please enter CSV data', 'warning');
        return;
    }
    
    const lines = csvInput.split('\n');
    let importedCount = 0;
    
    for (const line of lines) {
        if (!line.trim()) continue;
        
        const parts = line.split(',').map(p => p.trim());
        
        if (parts.length >= 3) {
            const room = {
                id: `room_${Date.now()}_${importedCount}`,
                label: parts[0] || `Room ${AppState.rooms.length + 1}`,
                length_m: parseFloat(parts[1]) || 4.0,
                width_m: parseFloat(parts[2]) || 3.5,
                height_m: parseFloat(parts[3]) || 3.0,
                room_type: parts[4] || 'Other'
            };
            
            if (!isNaN(room.length_m) && !isNaN(room.width_m)) {
                AppState.rooms.push(room);
                importedCount++;
            }
        }
    }
    
    if (importedCount > 0) {
        updateRoomList();
        updateEstimationTab();
        saveToLocalStorage();
        document.getElementById('csv-input').value = '';
        showToast(`Imported ${importedCount} room(s)`, 'success');
    } else {
        showToast('No valid rooms found in CSV data', 'error');
    }
}

function updateRoomList() {
    const rooms = AppState.rooms;
    const tableBody = document.getElementById('room-table-body');
    const noRoomsMsg = document.getElementById('no-rooms-msg');
    
    // Update metrics
    const totalArea = rooms.reduce((sum, r) => sum + (r.length_m * r.width_m), 0);
    const totalAreaFt = totalArea * 10.7639;
    
    document.getElementById('total-rooms').textContent = rooms.length;
    document.getElementById('total-area-m2').textContent = `${totalArea.toFixed(2)} m²`;
    document.getElementById('total-area-ft2').textContent = `${totalAreaFt.toFixed(2)} ft²`;
    document.getElementById('avg-room-size').textContent = rooms.length > 0 
        ? `${(totalArea / rooms.length).toFixed(2)} m²` 
        : '0.00 m²';
    
    // Update table
    if (rooms.length === 0) {
        tableBody.innerHTML = '';
        noRoomsMsg.style.display = 'block';
        document.querySelector('.room-table').style.display = 'none';
        return;
    }
    
    noRoomsMsg.style.display = 'none';
    document.querySelector('.room-table').style.display = 'table';
    
    tableBody.innerHTML = rooms.map((room, index) => {
        const area_m2 = room.length_m * room.width_m;
        const area_ft2 = area_m2 * 10.7639;
        
        return `
            <tr>
                <td>${index + 1}</td>
                <td><strong>${room.label}</strong></td>
                <td>📏 ${room.length_m}m × ${room.width_m}m × ${room.height_m}m</td>
                <td>📐 ${area_m2.toFixed(2)}</td>
                <td>📐 ${area_ft2.toFixed(2)}</td>
                <td>🏷️ ${room.room_type}</td>
                <td class="actions">
                    <button class="btn btn-secondary btn-small" onclick="editRoom('${room.id}')">✏️</button>
                    <button class="btn btn-danger btn-small" onclick="deleteRoom('${room.id}')">🗑️</button>
                </td>
            </tr>
        `;
    }).join('');
    
    // Update analytics if tab is visible
    updateAnalytics();
}

function editRoom(roomId) {
    const room = AppState.rooms.find(r => r.id === roomId);
    if (!room) return;
    
    document.getElementById('edit-room-id').value = room.id;
    document.getElementById('edit-room-label').value = room.label;
    document.getElementById('edit-room-length').value = room.length_m;
    document.getElementById('edit-room-width').value = room.width_m;
    document.getElementById('edit-room-height').value = room.height_m;
    document.getElementById('edit-room-type').value = room.room_type;
    
    openModal('edit-room-modal');
}

function saveRoomEdit(event) {
    event.preventDefault();
    
    const roomId = document.getElementById('edit-room-id').value;
    const room = AppState.rooms.find(r => r.id === roomId);
    
    if (!room) return;
    
    room.label = document.getElementById('edit-room-label').value;
    room.length_m = parseFloat(document.getElementById('edit-room-length').value);
    room.width_m = parseFloat(document.getElementById('edit-room-width').value);
    room.height_m = parseFloat(document.getElementById('edit-room-height').value);
    room.room_type = document.getElementById('edit-room-type').value;
    
    updateRoomList();
    updateEstimationTab();
    saveToLocalStorage();
    closeModal('edit-room-modal');
    
    showToast(`Updated ${room.label}`, 'success');
}

function deleteRoom(roomId) {
    const room = AppState.rooms.find(r => r.id === roomId);
    if (!room) return;
    
    if (confirm(`Delete "${room.label}"?`)) {
        AppState.rooms = AppState.rooms.filter(r => r.id !== roomId);
        updateRoomList();
        updateEstimationTab();
        saveToLocalStorage();
        showToast(`Deleted ${room.label}`, 'info');
    }
}

// ============================================================================
// ESTIMATION TAB
// ============================================================================

function updateEstimationTab() {
    const hasRooms = AppState.rooms.length > 0;
    
    document.getElementById('no-rooms-warning').style.display = hasRooms ? 'none' : 'block';
    document.getElementById('estimation-content').classList.toggle('hidden', !hasRooms);
    
    if (hasRooms) {
        const totalPerimeter = AppState.rooms.reduce((sum, r) => sum + 2 * (r.length_m + r.width_m), 0);
        document.getElementById('auto-wall-length').textContent = totalPerimeter.toFixed(2);
        document.getElementById('manual-wall-length').value = totalPerimeter.toFixed(2);
    }
}

function toggleWallLength() {
    const isManual = document.querySelector('input[name="wall-option"]:checked').value === 'manual';
    document.getElementById('manual-wall-group').classList.toggle('hidden', !isManual);
    document.getElementById('auto-wall-info').classList.toggle('hidden', isManual);
}

// ============================================================================
// MATERIAL CALCULATIONS
// ============================================================================

function calculateEstimation() {
    if (AppState.rooms.length === 0) {
        showToast('Please add rooms first', 'warning');
        return;
    }
    
    // Get parameters
    const slabThickness = parseFloat(document.getElementById('slab-thickness').value);
    const concreteGrade = document.getElementById('concrete-grade').value;
    const extraConcrete = parseFloat(document.getElementById('extra-concrete').value) || 0;
    
    const wallHeight = parseFloat(document.getElementById('wall-height').value);
    const wallThickness = parseFloat(document.getElementById('wall-thickness').value);
    const brickType = document.getElementById('brick-type').value;
    const openingDeduction = parseFloat(document.getElementById('opening-deduction').value) / 100;
    
    const steelPct = parseFloat(document.getElementById('steel-pct').value);
    const plasterThickness = parseFloat(document.getElementById('plaster-thickness').value);
    const tileSize = document.getElementById('tile-size').value;
    
    // Wall length
    const isManualWall = document.querySelector('input[name="wall-option"]:checked').value === 'manual';
    const wallLength = isManualWall 
        ? parseFloat(document.getElementById('manual-wall-length').value)
        : AppState.rooms.reduce((sum, r) => sum + 2 * (r.length_m + r.width_m), 0);
    
    // Calculate totals
    const totalArea = AppState.rooms.reduce((sum, r) => sum + r.length_m * r.width_m, 0);
    const totalPerimeter = wallLength;
    
    // Concrete calculation
    const slabVolume = totalArea * slabThickness;
    const totalConcreteVolume = slabVolume + extraConcrete;
    const concreteResults = calculateConcreteMaterials(totalConcreteVolume, CONCRETE_GRADES[concreteGrade]);
    
    // Steel calculation
    const steelResults = calculateSteelReinforcement(totalConcreteVolume, 'slab', steelPct);
    
    // Masonry calculation
    const masonryResults = calculateMasonry(wallLength, wallHeight, wallThickness, BRICK_TYPES[brickType], openingDeduction);
    
    // Plastering calculation (both sides of wall + ceiling)
    const plasterArea = (masonryResults.net_wall_area_m2 * 2) + totalArea;
    const plasterResults = calculatePlastering(plasterArea, plasterThickness);
    
    // Flooring calculation
    const tileDims = tileSize.split('x').map(Number);
    const flooringResults = calculateFlooring(totalArea, tileDims);
    
    // Cost calculation
    const rates = getMaterialRates();
    const allMaterials = {
        cement_bags: concreteResults.cement_bags + masonryResults.mortar_cement_bags + plasterResults.cement_bags,
        sand_m3: concreteResults.sand_m3 + masonryResults.mortar_sand_m3 + plasterResults.sand_m3,
        aggregate_m3: concreteResults.aggregate_m3,
        bricks_count: masonryResults.bricks_count,
        steel_kg: steelResults.steel_kg,
        water_liters: concreteResults.water_liters
    };
    const costs = calculateMaterialCosts(allMaterials, rates);
    
    // Store results
    AppState.estimationResults = {
        totalArea,
        concrete: concreteResults,
        steel: steelResults,
        masonry: masonryResults,
        plastering: plasterResults,
        flooring: flooringResults,
        costs
    };
    
    displayResults();
    saveToLocalStorage();
    
    showToast('Estimation completed!', 'success');
    
    // Switch to results tab
    document.querySelector('[data-tab="results"]').click();
}

function calculateConcreteMaterials(volumeM3, grade, cementBagVolume = 0.0347, wastagePct = 0.05) {
    // Dry volume factor (concrete shrinks ~52-54% when wet)
    const dryVolume = volumeM3 * 1.54;
    
    const [c, s, a] = grade.mixRatio;
    const total = c + s + a;
    
    const cementVol = dryVolume * (c / total) * (1 + wastagePct);
    const sandVol = dryVolume * (s / total) * (1 + wastagePct * 2);
    const aggVol = dryVolume * (a / total) * (1 + wastagePct);
    
    const cementBags = cementVol / cementBagVolume;
    const waterLiters = cementBags * 50 * grade.waterCementRatio;
    
    return {
        wet_volume_m3: round(volumeM3, 3),
        dry_volume_m3: round(dryVolume, 3),
        cement_bags: round(cementBags, 2),
        cement_kg: round(cementBags * 50, 2),
        cement_vol_m3: round(cementVol, 3),
        sand_m3: round(sandVol, 3),
        aggregate_m3: round(aggVol, 3),
        water_liters: round(waterLiters, 2)
    };
}

function calculateSteelReinforcement(concreteVolumeM3, elementType, steelPercentage = null) {
    const defaultPercentages = {
        slab: 0.8,
        beam: 1.5,
        column: 2.5,
        footing: 0.5,
        lintel: 1.0,
        staircase: 1.2
    };
    
    const pct = steelPercentage || defaultPercentages[elementType.toLowerCase()] || 1.0;
    const steelKg = concreteVolumeM3 * (pct / 100) * 7850;
    
    return {
        steel_percentage: pct,
        steel_kg: round(steelKg, 2),
        steel_tonnes: round(steelKg / 1000, 3)
    };
}

function calculateMasonry(wallLengthM, wallHeightM, wallThicknessM, brickType, openingDeductionPct = 0.15, wastagePct = 0.05) {
    // Gross wall area and volume
    const grossArea = wallLengthM * wallHeightM;
    const netArea = grossArea * (1 - openingDeductionPct);
    const wallVolume = netArea * wallThicknessM;
    
    // Bricks calculation
    const bricksNeeded = wallVolume * brickType.bricksPerM3 * (1 + wastagePct);
    
    // Mortar calculation (typically 25-30% of wall volume)
    const mortarVolume = wallVolume * 0.25;
    const mortarMix = [1, 6]; // cement:sand
    const [c, s] = mortarMix;
    const total = c + s;
    
    const mortarCementVol = mortarVolume * (c / total) * 1.33;
    const mortarSandVol = mortarVolume * (s / total) * 1.33;
    
    const cementBags = mortarCementVol / 0.0347;
    
    return {
        gross_wall_area_m2: round(grossArea, 2),
        net_wall_area_m2: round(netArea, 2),
        wall_volume_m3: round(wallVolume, 3),
        bricks_count: Math.round(bricksNeeded),
        mortar_volume_m3: round(mortarVolume, 3),
        mortar_cement_bags: round(cementBags, 2),
        mortar_sand_m3: round(mortarSandVol, 3)
    };
}

function calculatePlastering(areaM2, thicknessMm = 12, plasterMix = [1, 6], wastagePct = 0.10) {
    const thicknessM = thicknessMm / 1000;
    const plasterVolume = areaM2 * thicknessM * (1 + wastagePct);
    const dryVolume = plasterVolume * 1.33;
    
    const [c, s] = plasterMix;
    const total = c + s;
    
    const cementVol = dryVolume * (c / total);
    const sandVol = dryVolume * (s / total);
    
    const cementBags = cementVol / 0.0347;
    
    return {
        plaster_area_m2: round(areaM2, 2),
        plaster_volume_m3: round(plasterVolume, 4),
        cement_bags: round(cementBags, 2),
        sand_m3: round(sandVol, 3)
    };
}

function calculateFlooring(areaM2, tileSizeMm = [600, 600], wastagePct = 0.10) {
    const tileAreaM2 = (tileSizeMm[0] / 1000) * (tileSizeMm[1] / 1000);
    const tilesNeeded = (areaM2 / tileAreaM2) * (1 + wastagePct);
    
    // Adhesive: approximately 4-5 kg per m²
    const adhesiveKg = areaM2 * 4.5;
    
    // Grout: approximately 0.5 kg per m²
    const groutKg = areaM2 * 0.5;
    
    return {
        floor_area_m2: round(areaM2, 2),
        tiles_count: Math.round(tilesNeeded),
        tile_size: `${tileSizeMm[0]}x${tileSizeMm[1]}mm`,
        adhesive_kg: round(adhesiveKg, 2),
        grout_kg: round(groutKg, 2)
    };
}

function getMaterialRates() {
    return {
        cement_per_bag: parseFloat(document.getElementById('cement-rate').value) || 350,
        sand_per_m3: parseFloat(document.getElementById('sand-rate').value) || 1500,
        aggregate_per_m3: parseFloat(document.getElementById('aggregate-rate').value) || 1800,
        brick_per_unit: parseFloat(document.getElementById('brick-rate').value) || 8,
        steel_per_kg: parseFloat(document.getElementById('steel-rate').value) || 70,
        water_per_liter: 0.05,
        currency: document.getElementById('currency').value || 'INR'
    };
}

function calculateMaterialCosts(materials, rates) {
    const costs = {};
    
    if (materials.cement_bags) {
        costs.cement_cost = materials.cement_bags * rates.cement_per_bag;
    }
    if (materials.sand_m3) {
        costs.sand_cost = materials.sand_m3 * rates.sand_per_m3;
    }
    if (materials.aggregate_m3) {
        costs.aggregate_cost = materials.aggregate_m3 * rates.aggregate_per_m3;
    }
    if (materials.bricks_count) {
        costs.brick_cost = materials.bricks_count * rates.brick_per_unit;
    }
    if (materials.steel_kg) {
        costs.steel_cost = materials.steel_kg * rates.steel_per_kg;
    }
    if (materials.water_liters) {
        costs.water_cost = materials.water_liters * rates.water_per_liter;
    }
    
    costs.total_material_cost = Object.values(costs).reduce((sum, val) => sum + val, 0);
    
    return Object.fromEntries(
        Object.entries(costs).map(([key, val]) => [key, round(val, 2)])
    );
}

function round(value, decimals) {
    return Math.round(value * Math.pow(10, decimals)) / Math.pow(10, decimals);
}

// ============================================================================
// DISPLAY RESULTS
// ============================================================================

function displayResults() {
    const results = AppState.estimationResults;
    if (!results) return;
    
    const rates = getMaterialRates();
    
    // Show results content
    document.getElementById('no-results-warning').style.display = 'none';
    document.getElementById('results-content').classList.remove('hidden');
    
    // Update summary metrics
    document.getElementById('result-area').textContent = `${results.totalArea.toFixed(2)} m²`;
    document.getElementById('result-concrete').textContent = `${results.concrete.wet_volume_m3.toFixed(2)} m³`;
    document.getElementById('result-bricks').textContent = results.masonry.bricks_count.toLocaleString();
    document.getElementById('result-cost').textContent = `${rates.currency} ${results.costs.total_material_cost.toLocaleString()}`;
    
    // Concrete results
    const concreteGrid = document.getElementById('concrete-results-grid');
    concreteGrid.innerHTML = `
        <div class="result-item">
            <div class="result-label">Wet Volume</div>
            <div class="result-value">${results.concrete.wet_volume_m3} m³</div>
        </div>
        <div class="result-item">
            <div class="result-label">Dry Volume</div>
            <div class="result-value">${results.concrete.dry_volume_m3} m³</div>
        </div>
        <div class="result-item">
            <div class="result-label">Cement</div>
            <div class="result-value">${results.concrete.cement_bags} bags</div>
        </div>
        <div class="result-item">
            <div class="result-label">Sand</div>
            <div class="result-value">${results.concrete.sand_m3} m³</div>
        </div>
        <div class="result-item">
            <div class="result-label">Aggregate</div>
            <div class="result-value">${results.concrete.aggregate_m3} m³</div>
        </div>
        <div class="result-item">
            <div class="result-label">Water</div>
            <div class="result-value">${results.concrete.water_liters} liters</div>
        </div>
    `;
    
    // Masonry results
    const masonryGrid = document.getElementById('masonry-results-grid');
    masonryGrid.innerHTML = `
        <div class="result-item">
            <div class="result-label">Wall Area (Gross)</div>
            <div class="result-value">${results.masonry.gross_wall_area_m2} m²</div>
        </div>
        <div class="result-item">
            <div class="result-label">Wall Area (Net)</div>
            <div class="result-value">${results.masonry.net_wall_area_m2} m²</div>
        </div>
        <div class="result-item">
            <div class="result-label">Wall Volume</div>
            <div class="result-value">${results.masonry.wall_volume_m3} m³</div>
        </div>
        <div class="result-item">
            <div class="result-label">Bricks Required</div>
            <div class="result-value">${results.masonry.bricks_count.toLocaleString()}</div>
        </div>
        <div class="result-item">
            <div class="result-label">Mortar Cement</div>
            <div class="result-value">${results.masonry.mortar_cement_bags} bags</div>
        </div>
        <div class="result-item">
            <div class="result-label">Mortar Sand</div>
            <div class="result-value">${results.masonry.mortar_sand_m3} m³</div>
        </div>
    `;
    
    // Steel results
    const steelGrid = document.getElementById('steel-results-grid');
    steelGrid.innerHTML = `
        <div class="result-item">
            <div class="result-label">Steel Percentage</div>
            <div class="result-value">${results.steel.steel_percentage}%</div>
        </div>
        <div class="result-item">
            <div class="result-label">Steel Weight</div>
            <div class="result-value">${results.steel.steel_kg} kg</div>
        </div>
        <div class="result-item">
            <div class="result-label">Steel Weight</div>
            <div class="result-value">${results.steel.steel_tonnes} tonnes</div>
        </div>
    `;
    
    // Plastering results
    const plasterGrid = document.getElementById('plaster-results-grid');
    plasterGrid.innerHTML = `
        <div class="result-item">
            <div class="result-label">Plaster Area</div>
            <div class="result-value">${results.plastering.plaster_area_m2} m²</div>
        </div>
        <div class="result-item">
            <div class="result-label">Cement</div>
            <div class="result-value">${results.plastering.cement_bags} bags</div>
        </div>
        <div class="result-item">
            <div class="result-label">Sand</div>
            <div class="result-value">${results.plastering.sand_m3} m³</div>
        </div>
    `;
    
    // Flooring results
    const flooringGrid = document.getElementById('flooring-results-grid');
    flooringGrid.innerHTML = `
        <div class="result-item">
            <div class="result-label">Floor Area</div>
            <div class="result-value">${results.flooring.floor_area_m2} m²</div>
        </div>
        <div class="result-item">
            <div class="result-label">Tiles (${results.flooring.tile_size})</div>
            <div class="result-value">${results.flooring.tiles_count} nos</div>
        </div>
        <div class="result-item">
            <div class="result-label">Tile Adhesive</div>
            <div class="result-value">${results.flooring.adhesive_kg} kg</div>
        </div>
        <div class="result-item">
            <div class="result-label">Grout</div>
            <div class="result-value">${results.flooring.grout_kg} kg</div>
        </div>
    `;
    
    // Cost table
    const costTableBody = document.getElementById('cost-table-body');
    const costItems = [
        { item: 'Cement', cost: results.costs.cement_cost || 0 },
        { item: 'Sand', cost: results.costs.sand_cost || 0 },
        { item: 'Aggregate', cost: results.costs.aggregate_cost || 0 },
        { item: 'Bricks', cost: results.costs.brick_cost || 0 },
        { item: 'Steel', cost: results.costs.steel_cost || 0 },
        { item: 'Water', cost: results.costs.water_cost || 0 }
    ];
    
    costTableBody.innerHTML = costItems.map(item => `
        <tr>
            <td>${item.item}</td>
            <td>${rates.currency} ${item.cost.toLocaleString()}</td>
        </tr>
    `).join('');
    
    document.getElementById('total-cost-cell').textContent = 
        `${rates.currency} ${results.costs.total_material_cost.toLocaleString()}`;
    
    // Render cost pie chart
    renderCostPieChart(costItems, rates.currency);
    
    // Update analytics
    updateAnalytics();
}

// ============================================================================
// CHARTS
// ============================================================================

function renderCostPieChart(costItems, currency) {
    const ctx = document.getElementById('cost-pie-chart');
    if (!ctx) return;
    
    if (costPieChart) {
        costPieChart.destroy();
    }
    
    const filteredItems = costItems.filter(item => item.cost > 0);
    
    costPieChart = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: filteredItems.map(item => item.item),
            datasets: [{
                data: filteredItems.map(item => item.cost),
                backgroundColor: [
                    '#3b82f6',
                    '#10b981',
                    '#f59e0b',
                    '#ef4444',
                    '#8b5cf6',
                    '#06b6d4'
                ],
                borderWidth: 2,
                borderColor: '#ffffff'
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            plugins: {
                legend: {
                    position: 'right'
                },
                title: {
                    display: true,
                    text: 'Material Cost Distribution'
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            const value = context.raw;
                            const total = context.dataset.data.reduce((a, b) => a + b, 0);
                            const percentage = ((value / total) * 100).toFixed(1);
                            return `${context.label}: ${currency} ${value.toLocaleString()} (${percentage}%)`;
                        }
                    }
                }
            }
        }
    });
}

function updateAnalytics() {
    const hasRooms = AppState.rooms.length > 0;
    
    document.getElementById('no-analytics-warning').style.display = hasRooms ? 'none' : 'block';
    document.getElementById('analytics-content').classList.toggle('hidden', !hasRooms);
    
    if (!hasRooms) return;
    
    // Room area chart
    const roomAreaCtx = document.getElementById('room-area-chart');
    if (roomAreaChart) roomAreaChart.destroy();
    
    roomAreaChart = new Chart(roomAreaCtx, {
        type: 'bar',
        data: {
            labels: AppState.rooms.map(r => r.label),
            datasets: [{
                label: 'Area (m²)',
                data: AppState.rooms.map(r => r.length_m * r.width_m),
                backgroundColor: AppState.rooms.map((_, i) => 
                    `hsl(${(i * 360 / AppState.rooms.length)}, 70%, 60%)`
                ),
                borderWidth: 1
            }]
        },
        options: {
            responsive: true,
            plugins: {
                legend: { display: false },
                title: { display: true, text: 'Room Areas' }
            },
            scales: {
                y: { beginAtZero: true }
            }
        }
    });
    
    // Room type chart
    const roomTypeCtx = document.getElementById('room-type-chart');
    if (roomTypeChart) roomTypeChart.destroy();
    
    const typeGroups = {};
    AppState.rooms.forEach(room => {
        const area = room.length_m * room.width_m;
        typeGroups[room.room_type] = (typeGroups[room.room_type] || 0) + area;
    });
    
    roomTypeChart = new Chart(roomTypeCtx, {
        type: 'pie',
        data: {
            labels: Object.keys(typeGroups),
            datasets: [{
                data: Object.values(typeGroups),
                backgroundColor: [
                    '#3b82f6', '#10b981', '#f59e0b', '#ef4444',
                    '#8b5cf6', '#06b6d4', '#ec4899', '#84cc16'
                ],
                borderWidth: 2,
                borderColor: '#ffffff'
            }]
        },
        options: {
            responsive: true,
            plugins: {
                legend: { position: 'right' },
                title: { display: true, text: 'Area by Room Type' }
            }
        }
    });
    
    // Materials chart (only if estimation exists)
    const materialAnalytics = document.getElementById('material-analytics');
    if (AppState.estimationResults) {
        materialAnalytics.classList.remove('hidden');
        
        const materialsCtx = document.getElementById('materials-chart');
        if (materialsChart) materialsChart.destroy();
        
        const results = AppState.estimationResults;
        const materials = [
            { name: 'Cement (Concrete)', value: results.concrete.cement_bags, unit: 'bags' },
            { name: 'Cement (Mortar)', value: results.masonry.mortar_cement_bags, unit: 'bags' },
            { name: 'Cement (Plaster)', value: results.plastering.cement_bags, unit: 'bags' },
            { name: 'Sand (Total)', value: results.concrete.sand_m3 + results.masonry.mortar_sand_m3 + results.plastering.sand_m3, unit: 'm³' },
            { name: 'Aggregate', value: results.concrete.aggregate_m3, unit: 'm³' },
            { name: 'Bricks', value: results.masonry.bricks_count / 100, unit: 'x100' },
            { name: 'Steel', value: results.steel.steel_kg / 10, unit: 'x10 kg' }
        ];
        
        materialsChart = new Chart(materialsCtx, {
            type: 'bar',
            data: {
                labels: materials.map(m => m.name),
                datasets: [{
                    label: 'Quantity (Normalized)',
                    data: materials.map(m => m.value),
                    backgroundColor: [
                        '#1e3a8a', '#3b82f6', '#60a5fa',
                        '#10b981', '#f59e0b', '#ef4444', '#8b5cf6'
                    ],
                    borderWidth: 1
                }]
            },
            options: {
                responsive: true,
                plugins: {
                    legend: { display: false },
                    title: { display: true, text: 'Material Quantities (Normalized Scale)' }
                },
                scales: {
                    y: { beginAtZero: true }
                }
            }
        });
    } else {
        materialAnalytics.classList.add('hidden');
    }
}

// ============================================================================
// EXPORT FUNCTIONS
// ============================================================================

function exportCSV() {
    if (!AppState.estimationResults) {
        showToast('No estimation results to export', 'warning');
        return;
    }
    
    const results = AppState.estimationResults;
    const rates = getMaterialRates();
    
    const rows = [
        ['Category', 'Item', 'Quantity', 'Unit', 'Rate', 'Amount'],
        ['Concrete', 'Cement', results.concrete.cement_bags, 'Bags', rates.cement_per_bag, results.concrete.cement_bags * rates.cement_per_bag],
        ['Concrete', 'Sand', results.concrete.sand_m3, 'm³', rates.sand_per_m3, results.concrete.sand_m3 * rates.sand_per_m3],
        ['Concrete', 'Aggregate', results.concrete.aggregate_m3, 'm³', rates.aggregate_per_m3, results.concrete.aggregate_m3 * rates.aggregate_per_m3],
        ['Masonry', 'Bricks', results.masonry.bricks_count, 'Nos', rates.brick_per_unit, results.masonry.bricks_count * rates.brick_per_unit],
        ['Masonry', 'Mortar Cement', results.masonry.mortar_cement_bags, 'Bags', rates.cement_per_bag, results.masonry.mortar_cement_bags * rates.cement_per_bag],
        ['Masonry', 'Mortar Sand', results.masonry.mortar_sand_m3, 'm³', rates.sand_per_m3, results.masonry.mortar_sand_m3 * rates.sand_per_m3],
        ['Steel', 'Reinforcement', results.steel.steel_kg, 'kg', rates.steel_per_kg, results.steel.steel_kg * rates.steel_per_kg],
        ['Plastering', 'Cement', results.plastering.cement_bags, 'Bags', rates.cement_per_bag, results.plastering.cement_bags * rates.cement_per_bag],
        ['Plastering', 'Sand', results.plastering.sand_m3, 'm³', rates.sand_per_m3, results.plastering.sand_m3 * rates.sand_per_m3],
        ['Flooring', 'Tiles', results.flooring.tiles_count, 'Nos', 50, results.flooring.tiles_count * 50]
    ];
    
    const csvContent = rows.map(row => row.join(',')).join('\n');
    downloadFile(csvContent, `BOQ_${AppState.project.name}_${getDateString()}.csv`, 'text/csv');
    
    showToast('CSV exported successfully', 'success');
}

function exportExcel() {
    if (!AppState.estimationResults) {
        showToast('No estimation results to export', 'warning');
        return;
    }
    
    const results = AppState.estimationResults;
    const rates = getMaterialRates();
    
    // BOQ Summary sheet data
    const boqData = [
        { Category: 'Concrete', Item: 'Cement', Quantity: results.concrete.cement_bags, Unit: 'Bags', Rate: rates.cement_per_bag, Amount: results.concrete.cement_bags * rates.cement_per_bag },
        { Category: 'Concrete', Item: 'Sand', Quantity: results.concrete.sand_m3, Unit: 'm³', Rate: rates.sand_per_m3, Amount: results.concrete.sand_m3 * rates.sand_per_m3 },
        { Category: 'Concrete', Item: 'Aggregate', Quantity: results.concrete.aggregate_m3, Unit: 'm³', Rate: rates.aggregate_per_m3, Amount: results.concrete.aggregate_m3 * rates.aggregate_per_m3 },
        { Category: 'Masonry', Item: 'Bricks', Quantity: results.masonry.bricks_count, Unit: 'Nos', Rate: rates.brick_per_unit, Amount: results.masonry.bricks_count * rates.brick_per_unit },
        { Category: 'Masonry', Item: 'Mortar Cement', Quantity: results.masonry.mortar_cement_bags, Unit: 'Bags', Rate: rates.cement_per_bag, Amount: results.masonry.mortar_cement_bags * rates.cement_per_bag },
        { Category: 'Steel', Item: 'Reinforcement', Quantity: results.steel.steel_kg, Unit: 'kg', Rate: rates.steel_per_kg, Amount: results.steel.steel_kg * rates.steel_per_kg },
        { Category: 'Plastering', Item: 'Cement', Quantity: results.plastering.cement_bags, Unit: 'Bags', Rate: rates.cement_per_bag, Amount: results.plastering.cement_bags * rates.cement_per_bag },
        { Category: 'Flooring', Item: 'Tiles', Quantity: results.flooring.tiles_count, Unit: 'Nos', Rate: 50, Amount: results.flooring.tiles_count * 50 }
    ];
    
    // Room details sheet data
    const roomData = AppState.rooms.map((room, index) => ({
        'S.No': index + 1,
        'Room': room.label,
        'Length (m)': room.length_m,
        'Width (m)': room.width_m,
        'Height (m)': room.height_m,
        'Area (m²)': round(room.length_m * room.width_m, 2),
        'Area (ft²)': round(room.length_m * room.width_m * 10.7639, 2),
        'Type': room.room_type
    }));
    
    // Create workbook
    const wb = XLSX.utils.book_new();
    
    const ws1 = XLSX.utils.json_to_sheet(boqData);
    XLSX.utils.book_append_sheet(wb, ws1, 'BOQ Summary');
    
    const ws2 = XLSX.utils.json_to_sheet(roomData);
    XLSX.utils.book_append_sheet(wb, ws2, 'Room Details');
    
    // Export
    XLSX.writeFile(wb, `BOQ_${AppState.project.name}_${getDateString()}.xlsx`);
    
    showToast('Excel exported successfully', 'success');
}

function exportPDF() {
    if (!AppState.estimationResults) {
        showToast('No estimation results to export', 'warning');
        return;
    }
    
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();
    const results = AppState.estimationResults;
    const rates = getMaterialRates();
    
    // Title
    doc.setFontSize(20);
    doc.setTextColor(30, 58, 138);
    doc.text('QUANTITY ESTIMATION REPORT', 105, 20, { align: 'center' });
    
    // Project info
    doc.setFontSize(11);
    doc.setTextColor(0, 0, 0);
    doc.text(`Project: ${AppState.project.name}`, 20, 35);
    doc.text(`Client: ${document.getElementById('client-name').value || 'N/A'}`, 20, 42);
    doc.text(`Location: ${document.getElementById('project-location').value || 'N/A'}`, 20, 49);
    doc.text(`Date: ${new Date().toLocaleDateString()}`, 20, 56);
    
    // Summary
    doc.setFontSize(14);
    doc.setTextColor(30, 58, 138);
    doc.text('Summary', 20, 70);
    
    doc.setFontSize(10);
    doc.setTextColor(0, 0, 0);
    doc.text(`Total Built-up Area: ${results.totalArea.toFixed(2)} m²`, 20, 80);
    doc.text(`Total Concrete: ${results.concrete.wet_volume_m3} m³`, 20, 87);
    doc.text(`Total Bricks: ${results.masonry.bricks_count.toLocaleString()}`, 20, 94);
    doc.text(`Total Cost: ${rates.currency} ${results.costs.total_material_cost.toLocaleString()}`, 20, 101);
    
    // Material table
    doc.setFontSize(14);
    doc.setTextColor(30, 58, 138);
    doc.text('Material Summary', 20, 115);
    
    const tableData = [
        ['Cement', `${results.concrete.cement_bags.toFixed(2)}`, 'Bags', `${rates.cement_per_bag}`, `${(results.concrete.cement_bags * rates.cement_per_bag).toFixed(2)}`],
        ['Sand', `${results.concrete.sand_m3.toFixed(3)}`, 'm³', `${rates.sand_per_m3}`, `${(results.concrete.sand_m3 * rates.sand_per_m3).toFixed(2)}`],
        ['Aggregate', `${results.concrete.aggregate_m3.toFixed(3)}`, 'm³', `${rates.aggregate_per_m3}`, `${(results.concrete.aggregate_m3 * rates.aggregate_per_m3).toFixed(2)}`],
        ['Bricks', `${results.masonry.bricks_count}`, 'Nos', `${rates.brick_per_unit}`, `${(results.masonry.bricks_count * rates.brick_per_unit).toFixed(2)}`],
        ['Steel', `${results.steel.steel_kg.toFixed(2)}`, 'kg', `${rates.steel_per_kg}`, `${(results.steel.steel_kg * rates.steel_per_kg).toFixed(2)}`]
    ];
    
    doc.autoTable({
        startY: 120,
        head: [['Item', 'Quantity', 'Unit', 'Rate', 'Amount']],
        body: tableData,
        theme: 'grid',
        headStyles: { fillColor: [30, 58, 138] },
        styles: { fontSize: 9 }
    });
    
    // Room details
    const finalY = doc.lastAutoTable.finalY + 15;
    doc.setFontSize(14);
    doc.setTextColor(30, 58, 138);
    doc.text('Room Details', 20, finalY);
    
    const roomTableData = AppState.rooms.map((room, i) => [
        i + 1,
        room.label,
        `${room.length_m} x ${room.width_m}`,
        `${(room.length_m * room.width_m).toFixed(2)}`,
        room.room_type
    ]);
    
    doc.autoTable({
        startY: finalY + 5,
        head: [['#', 'Room', 'Dimensions (m)', 'Area (m²)', 'Type']],
        body: roomTableData,
        theme: 'grid',
        headStyles: { fillColor: [30, 58, 138] },
        styles: { fontSize: 9 }
    });
    
    // Footer
    const pageCount = doc.internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
        doc.setPage(i);
        doc.setFontSize(8);
        doc.setTextColor(128, 128, 128);
        doc.text(
            'Professional Quantity Estimator - For estimation purposes only',
            105, 290, { align: 'center' }
        );
    }
    
    doc.save(`Report_${AppState.project.name}_${getDateString()}.pdf`);
    
    showToast('PDF exported successfully', 'success');
}

// ============================================================================
// PROJECT SAVE/LOAD
// ============================================================================

function saveProject() {
    const projectData = {
        ...AppState.project,
        name: document.getElementById('project-name').value,
        clientName: document.getElementById('client-name').value,
        location: document.getElementById('project-location').value,
        rooms: AppState.rooms,
        estimationResults: AppState.estimationResults,
        materialRates: getMaterialRates()
    };
    
    const jsonString = JSON.stringify(projectData, null, 2);
    downloadFile(jsonString, `${projectData.name.replace(/\s+/g, '_')}.json`, 'application/json');
    
    showToast('Project saved successfully', 'success');
}

function loadProject(event) {
    const file = event.target.files[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = (e) => {
        try {
            const projectData = JSON.parse(e.target.result);
            
            // Restore state
            AppState.project = {
                name: projectData.name || 'Loaded Project',
                clientName: projectData.clientName || '',
                location: projectData.location || '',
                createdDate: projectData.createdDate || new Date().toISOString()
            };
            
            AppState.rooms = projectData.rooms || [];
            AppState.estimationResults = projectData.estimationResults || null;
            
            // Update UI
            document.getElementById('project-name').value = AppState.project.name;
            document.getElementById('client-name').value = AppState.project.clientName;
            document.getElementById('project-location').value = AppState.project.location;
            
            if (projectData.materialRates) {
                document.getElementById('currency').value = projectData.materialRates.currency || 'INR';
                document.getElementById('cement-rate').value = projectData.materialRates.cement_per_bag || 350;
                document.getElementById('sand-rate').value = projectData.materialRates.sand_per_m3 || 1500;
                document.getElementById('aggregate-rate').value = projectData.materialRates.aggregate_per_m3 || 1800;
                document.getElementById('brick-rate').value = projectData.materialRates.brick_per_unit || 8;
                document.getElementById('steel-rate').value = projectData.materialRates.steel_per_kg || 70;
            }
            
            updateRoomList();
            updateEstimationTab();
            
            if (AppState.estimationResults) {
                displayResults();
            }
            
            saveToLocalStorage();
            
            showToast('Project loaded successfully', 'success');
            
        } catch (error) {
            console.error('Load error:', error);
            showToast('Failed to load project file', 'error');
        }
    };
    reader.readAsText(file);
    
    // Reset file input
    event.target.value = '';
}

function saveToLocalStorage() {
    try {
        const data = {
            project: AppState.project,
            rooms: AppState.rooms,
            estimationResults: AppState.estimationResults
        };
        localStorage.setItem('quantityEstimator', JSON.stringify(data));
    } catch (error) {
        console.error('Failed to save to localStorage:', error);
    }
}

function loadFromLocalStorage() {
    try {
        const saved = localStorage.getItem('quantityEstimator');
        if (saved) {
            const data = JSON.parse(saved);
            
            if (data.project) {
                AppState.project = data.project;
                document.getElementById('project-name').value = data.project.name || 'New Project';
                document.getElementById('client-name').value = data.project.clientName || '';
                document.getElementById('project-location').value = data.project.location || '';
            }
            
            if (data.rooms) {
                AppState.rooms = data.rooms;
            }
            
            if (data.estimationResults) {
                AppState.estimationResults = data.estimationResults;
            }
        }
    } catch (error) {
        console.error('Failed to load from localStorage:', error);
    }
}

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================

function downloadFile(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}

function getDateString() {
    const now = new Date();
    return now.toISOString().split('T')[0].replace(/-/g, '');
}

// ============================================================================
// UI HELPERS
// ============================================================================

function toggleCollapsible(button) {
    button.classList.toggle('active');
    const content = button.nextElementSibling;
    content.classList.toggle('active');
}

function toggleAccordion(button) {
    const isActive = button.classList.contains('active');
    
    // Close all accordion items in the same accordion
    const accordion = button.closest('.accordion');
    accordion.querySelectorAll('.accordion-header').forEach(header => {
        header.classList.remove('active');
        header.nextElementSibling.classList.remove('active');
    });
    
    // Toggle clicked item
    if (!isActive) {
        button.classList.add('active');
        button.nextElementSibling.classList.add('active');
    }
}

function openModal(modalId) {
    document.getElementById(modalId).classList.add('active');
    document.body.style.overflow = 'hidden';
}

function closeModal(modalId) {
    document.getElementById(modalId).classList.remove('active');
    document.body.style.overflow = '';
}

// Close modal on outside click
document.addEventListener('click', (e) => {
    if (e.target.classList.contains('modal')) {
        e.target.classList.remove('active');
        document.body.style.overflow = '';
    }
});

// Close modal on Escape key
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        document.querySelectorAll('.modal.active').forEach(modal => {
            modal.classList.remove('active');
        });
        document.body.style.overflow = '';
    }
});

// ============================================================================
// TOAST NOTIFICATIONS
// ============================================================================

function showToast(message, type = 'info', duration = 3000) {
    const container = document.getElementById('toast-container');
    
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    
    const icons = {
        success: '✓',
        error: '✕',
        warning: '⚠',
        info: 'ℹ'
    };
    
    toast.innerHTML = `
        <span class="toast-icon">${icons[type] || icons.info}</span>
        <span class="toast-message">${message}</span>
    `;
    
    container.appendChild(toast);
    
    // Auto remove
    setTimeout(() => {
        toast.style.animation = 'slideOut 0.3s ease forwards';
        setTimeout(() => {
            if (toast.parentNode) {
                toast.parentNode.removeChild(toast);
            }
        }, 300);
    }, duration);
}

// ============================================================================
// KEYBOARD SHORTCUTS
// ============================================================================

document.addEventListener('keydown', (e) => {
    // Ctrl/Cmd + S to save project
    if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        saveProject();
    }
    
    // Ctrl/Cmd + E to run estimation
    if ((e.ctrlKey || e.metaKey) && e.key === 'e') {
        e.preventDefault();
        if (AppState.rooms.length > 0) {
            calculateEstimation();
        }
    }
});

// ============================================================================
// RESPONSIVE SIDEBAR TOGGLE (for mobile)
// ============================================================================

function toggleSidebar() {
    const sidebar = document.getElementById('sidebar');
    sidebar.classList.toggle('mobile-visible');
}

// Add mobile toggle button dynamically
function addMobileSidebarToggle() {
    if (window.innerWidth <= 992) {
        if (!document.getElementById('sidebar-toggle')) {
            const toggleBtn = document.createElement('button');
            toggleBtn.id = 'sidebar-toggle';
            toggleBtn.className = 'btn btn-primary sidebar-toggle-btn';
            toggleBtn.innerHTML = '☰ Settings';
            toggleBtn.onclick = toggleSidebar;
            
            const header = document.querySelector('.app-header');
            header.appendChild(toggleBtn);
        }
    }
}

window.addEventListener('resize', addMobileSidebarToggle);
window.addEventListener('load', addMobileSidebarToggle);

// ============================================================================
// PRINT FUNCTIONALITY
// ============================================================================

function printResults() {
    if (!AppState.estimationResults) {
        showToast('No results to print', 'warning');
        return;
    }
    
    window.print();
}

// ============================================================================
// DATA VALIDATION HELPERS
// ============================================================================

function validateDimension(value, min = 0.1, max = 1000) {
    const num = parseFloat(value);
    if (isNaN(num)) return false;
    if (num < min || num > max) return false;
    return true;
}

function sanitizeInput(input) {
    if (typeof input !== 'string') return input;
    return input.replace(/[<>\"\'&]/g, '');
}

// ============================================================================
// ENHANCED OCR TEXT PARSING
// ============================================================================

function parseRoomLabelsFromText(text) {
    const roomPatterns = [
        /(?:room|bedroom|kitchen|bathroom|living|dining|hall|store|study|toilet|wc|garage|balcony|terrace)\s*(?:\d+|[a-z])?/gi,
        /(?:bed|bath|kit|liv|din)\s*\d*/gi,
        /(?:master|guest|kids|servant)\s*(?:room|bedroom)?/gi
    ];
    
    const labels = [];
    
    for (const pattern of roomPatterns) {
        let match;
        while ((match = pattern.exec(text)) !== null) {
            const label = match[0].trim();
            if (!labels.includes(label)) {
                labels.push(label);
            }
        }
    }
    
    return labels;
}

// ============================================================================
// AUTO-SAVE FUNCTIONALITY
// ============================================================================

let autoSaveTimeout = null;

function triggerAutoSave() {
    if (autoSaveTimeout) {
        clearTimeout(autoSaveTimeout);
    }
    
    autoSaveTimeout = setTimeout(() => {
        saveToLocalStorage();
    }, 2000); // Save 2 seconds after last change
}

// Add auto-save listeners to inputs
document.addEventListener('DOMContentLoaded', () => {
    const inputs = document.querySelectorAll('input, select, textarea');
    inputs.forEach(input => {
        input.addEventListener('change', triggerAutoSave);
    });
});

// ============================================================================
// UNIT CONVERSION HELPERS
// ============================================================================

const UnitConverter = {
    // Length conversions to meters
    toMeters(value, fromUnit) {
        const factors = {
            mm: 0.001,
            cm: 0.01,
            m: 1,
            km: 1000,
            in: 0.0254,
            ft: 0.3048,
            yd: 0.9144
        };
        return value * (factors[fromUnit] || 1);
    },
    
    // Area conversions to square meters
    toSquareMeters(value, fromUnit) {
        const factors = {
            'mm²': 0.000001,
            'cm²': 0.0001,
            'm²': 1,
            'km²': 1000000,
            'in²': 0.00064516,
            'ft²': 0.092903,
            'yd²': 0.836127,
            'acre': 4046.86,
            'hectare': 10000
        };
        return value * (factors[fromUnit] || 1);
    },
    
    // Volume conversions to cubic meters
    toCubicMeters(value, fromUnit) {
        const factors = {
            'mm³': 0.000000001,
            'cm³': 0.000001,
            'm³': 1,
            'L': 0.001,
            'gal': 0.00378541,
            'ft³': 0.0283168
        };
        return value * (factors[fromUnit] || 1);
    },
    
    // Format number with appropriate precision
    format(value, decimals = 2) {
        if (value >= 1000000) {
            return (value / 1000000).toFixed(decimals) + 'M';
        }
        if (value >= 1000) {
            return (value / 1000).toFixed(decimals) + 'K';
        }
        return value.toFixed(decimals);
    }
};

// ============================================================================
// CALCULATION PRESETS
// ============================================================================

const CalculationPresets = {
    residential: {
        slabThickness: 0.12,
        wallThickness: 0.23,
        wallHeight: 3.0,
        steelPct: 0.8,
        openingDeduction: 15,
        concreteGrade: 'M20'
    },
    commercial: {
        slabThickness: 0.15,
        wallThickness: 0.23,
        wallHeight: 3.5,
        steelPct: 1.0,
        openingDeduction: 20,
        concreteGrade: 'M25'
    },
    industrial: {
        slabThickness: 0.20,
        wallThickness: 0.35,
        wallHeight: 4.5,
        steelPct: 1.2,
        openingDeduction: 25,
        concreteGrade: 'M30'
    }
};

function applyPreset(presetName) {
    const preset = CalculationPresets[presetName];
    if (!preset) return;
    
    document.getElementById('slab-thickness').value = preset.slabThickness;
    document.getElementById('wall-thickness').value = preset.wallThickness;
    document.getElementById('wall-height').value = preset.wallHeight;
    document.getElementById('steel-pct').value = preset.steelPct;
    document.getElementById('opening-deduction').value = preset.openingDeduction;
    document.getElementById('opening-value').textContent = preset.openingDeduction;
    document.getElementById('concrete-grade').value = preset.concreteGrade;
    
    showToast(`Applied ${presetName} preset`, 'info');
}

// ============================================================================
// EXPORT ALL FUNCTIONS TO WINDOW (for HTML onclick handlers)
// ============================================================================

window.extractDimensions = extractDimensions;
window.addDimensionAsRoom = addDimensionAsRoom;
window.addRoom = addRoom;
window.importRoomsCSV = importRoomsCSV;
window.editRoom = editRoom;
window.saveRoomEdit = saveRoomEdit;
window.deleteRoom = deleteRoom;
window.toggleWallLength = toggleWallLength;
window.calculateEstimation = calculateEstimation;
window.exportCSV = exportCSV;
window.exportExcel = exportExcel;
window.exportPDF = exportPDF;
window.saveProject = saveProject;
window.loadProject = loadProject;
window.toggleCollapsible = toggleCollapsible;
window.toggleAccordion = toggleAccordion;
window.openModal = openModal;
window.closeModal = closeModal;
window.toggleSidebar = toggleSidebar;
window.printResults = printResults;
window.applyPreset = applyPreset;

// ============================================================================
// INITIALIZATION COMPLETE LOG
// ============================================================================

console.log('%c Professional Quantity Estimator v2.0 ', 
    'background: linear-gradient(90deg, #1e3a8a, #3b82f6); color: white; padding: 10px; border-radius: 5px; font-size: 14px;');
console.log('Ready to estimate quantities!');
