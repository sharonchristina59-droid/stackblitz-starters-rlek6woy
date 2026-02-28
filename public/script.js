// 1. Initialize the PDF Worker (Must be at the top)
pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com';

const uploadZone = document.getElementById('uploadZone');
const resumeFiles = document.getElementById('resumeFiles');
const browseBtn = document.getElementById('browseBtn');
const filesList = document.getElementById('filesList');
const analyzeBtn = document.getElementById('analyzeBtn');
const loading = document.getElementById('loading');
const results = document.getElementById('results');

let uploadedFiles = [];

browseBtn.addEventListener('click', () => resumeFiles.click());
resumeFiles.addEventListener('change', (e) => handleFiles(e.target.files));

uploadZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    uploadZone.style.borderColor = '#764ba2';
});

uploadZone.addEventListener('dragleave', (e) => {
    e.preventDefault();
    uploadZone.style.borderColor = '#ddd';
});

uploadZone.addEventListener('drop', (e) => {
    e.preventDefault();
    uploadZone.style.borderColor = '#ddd';
    handleFiles(e.dataTransfer.files);
});

// 2. Updated to allow PDF and Text files
function handleFiles(files) {
    Array.from(files).forEach(file => {
        const isAllowed = file.type === 'text/plain' || file.type === 'application/pdf';
        if (isAllowed && !uploadedFiles.find(f => f.name === file.name)) {
            uploadedFiles.push(file);
            updateFilesList();
        }
    });
    analyzeBtn.disabled = uploadedFiles.length === 0;
}

function updateFilesList() {
    filesList.innerHTML = '';
    uploadedFiles.forEach(file => {
        const item = document.createElement('div');
        item.className = 'file-item';
        item.innerHTML = `<span> ${file.name}</span><button onclick="removeFile('${file.name}')">✕</button>`;
        filesList.appendChild(item);
    });
}

window.removeFile = function(name) {
    uploadedFiles = uploadedFiles.filter(f => f.name !== name);
    updateFilesList();
    analyzeBtn.disabled = uploadedFiles.length === 0;
}

// 3. New Helper Function: Extracts text from PDF files
async function extractTextFromPDF(file) {
    try {
        const arrayBuffer = await file.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
        let fullText = "";
        
        for (let i = 1; i <= pdf.numPages; i++) {
            const page = await pdf.getPage(i);
            const content = await page.getTextContent();
            const strings = content.items.map(item => item.str);
            fullText += strings.join(' ') + "\n";
        }
        return fullText;
    } catch (error) {
        console.error("Error reading PDF:", file.name, error);
        return "";
    }
}

function analyzeCandidate(resumeText, jobReq, fileName) {
    const text = resumeText.toLowerCase();
    let score = 0;
    const matchedSkills = [];
    const missingSkills = [];

    // Score Skills (Max 20 pts)
    jobReq.skills.forEach(skill => {
        if (skill && text.includes(skill)) {
            matchedSkills.push(skill);
            score += 20;
        } else if (skill) {
            missingSkills.push(skill);
        }
    });

    // Score Experience (Max 30 pts)
    const expMatch = text.match(/(\d+)\+?\s*years?/i);
    const candidateExp = expMatch ? parseInt(expMatch[1]) : 0;

    if (candidateExp >= jobReq.experience && jobReq.experience > 0) {
        score += 30;
    } else if (jobReq.experience > 0) {
        score += (candidateExp / jobReq.experience) * 30;
    }

    // Score Title Match (Max 20 pts)
    if (jobReq.title && text.includes(jobReq.title.toLowerCase())) {
        score += 20;
    }

    // Keyword density (Max 30 pts)
    const descWords = jobReq.description.split(' ').filter(w => w.length > 4);
    if (descWords.length > 0) {
        const matchedWords = descWords.filter(word => text.includes(word));
        score += (matchedWords.length / descWords.length) * 30;
    }

    return {
        name: fileName.replace('.pdf', '').replace('.txt', ''),
        score: Math.min(Math.round(score), 100),
        experience: candidateExp,
        matchedSkills,
        missingSkills
    };
}

// 4. Updated Analyze Button with PDF support
analyzeBtn.addEventListener('click', async () => {
    loading.classList.remove('hidden');
    results.classList.add('hidden');

    const jobReq = {
        title: document.getElementById('jobTitle').value,
        description: document.getElementById('jobDescription').value.toLowerCase(),
        skills: document.getElementById('requiredSkills').value.split(',').map(s => s.trim().toLowerCase()),
        experience: parseInt(document.getElementById('experienceYears').value) || 0
    };

    const candidates = [];
    for (const file of uploadedFiles) {
        let text = "";
        if (file.type === 'application/pdf') {
            text = await extractTextFromPDF(file);
        } else {
            text = await file.text();
        }
        candidates.push(analyzeCandidate(text, jobReq, file.name));
    }

    candidates.sort((a, b) => b.score - a.score);

    // Artificial delay for UI feedback
    setTimeout(() => {
        displayResults(candidates);
        loading.classList.add('hidden');
        results.classList.remove('hidden');
    }, 1500);
});

function displayResults(candidates) {
    document.getElementById('totalCandidates').textContent = candidates.length;
    const avgScore = candidates.length > 0 
        ? Math.round(candidates.reduce((sum, c) => sum + c.score, 0) / candidates.length) 
        : 0;
    document.getElementById('avgScore').textContent = avgScore + '%';
    document.getElementById('topMatches').textContent = candidates.filter(c => c.score > 70).length;

    const candidatesList = document.getElementById('candidatesList');
    candidatesList.innerHTML = '';

    candidates.forEach((candidate, index) => {
        const card = document.createElement('div');
        card.className = 'candidate-card';
        card.innerHTML = `
            <div class="candidate-header">
                <h3>${index + 1}. ${candidate.name}</h3>
                <span class="score-badge">${candidate.score}% Match</span>
            </div>
            <div class="candidate-details">
                <p><strong>Detected Experience:</strong> ${candidate.experience} years</p>
                <p><strong>Matched Skills:</strong> ${candidate.matchedSkills.join(', ') || 'None identified'}</p>
                <p><strong>Missing Key Skills:</strong> <span style="color:#d9534f">${candidate.missingSkills.join(', ') || 'None'}</span></p>
            </div>
        `;
        candidatesList.appendChild(card);
    });
}

