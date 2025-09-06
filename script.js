document.addEventListener('DOMContentLoaded', () => {
    // --- Elemen DOM ---
    const video = document.getElementById('webcam-feed');
    const pCanvas = document.getElementById('processing-canvas');
    const pCtx = pCanvas.getContext('2d', { willReadFrequently: true });
    const gCanvas = document.getElementById('graph-canvas');
    const gCtx = gCanvas.getContext('2d');
    const bpmValue = document.getElementById('bpm-value');
    const heartIcon = document.getElementById('heart-icon');
    const statusText = document.getElementById('status-text');

    // --- Variabel Analisis Sinyal ---
    const rawData = [];
    const smoothedData = [];
    const timestamps = [];
    const bufferSize = 250; // Buffer lebih besar untuk analisis lebih baik
    const movingAverageWindow = 5; // Ukuran window untuk filter perhalus

    // --- Setup Webcam ---
    async function setupWebcam() {
        try {
            statusText.textContent = "Meminta izin webcam...";
            const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 320, height: 240 } });
            video.srcObject = stream;
            video.addEventListener('loadeddata', () => {
                pCanvas.width = video.videoWidth;
                pCanvas.height = video.videoHeight;
                gCanvas.width = gCanvas.offsetWidth;
                gCanvas.height = gCanvas.offsetHeight;
                statusText.textContent = "Letakkan jari Anda pada kamera.";
                processFrames();
            });
        } catch (err) {
            statusText.textContent = "Error: Gagal mengakses webcam!";
            alert("Gagal mengakses webcam. Pastikan Anda memberikan izin dan menjalankan halaman ini dari server (https:// atau localhost).");
        }
    }

    // --- Pemrosesan Frame Video ---
    function processFrames() {
        pCtx.drawImage(video, 0, 0, pCanvas.width, pCanvas.height);
        const imageData = pCtx.getImageData(0, 0, pCanvas.width, pCanvas.height).data;
        
        let redSum = 0;
        for (let i = 0; i < imageData.length; i += 4) {
            redSum += imageData[i];
        }
        const redAverage = redSum / (imageData.length / 4);

        if (redAverage < 100) { // Cek apakah jari sudah menutupi
            statusText.textContent = "Letakkan jari Anda pada kamera.";
            requestAnimationFrame(processFrames);
            return;
        }

        // 1. Tambah data mentah & terapkan filter
        rawData.push(redAverage);
        if (rawData.length > bufferSize) rawData.shift();
        
        applyMovingAverage();
        
        // 2. Gambar grafik
        drawGraph();

        // 3. Deteksi puncak denyut dari data yang sudah dihaluskan
        const peakDetected = findPeak();
        if (peakDetected) {
            const now = Date.now();
            if (timestamps.length === 0 || now - timestamps[timestamps.length - 1] > 400) {
                timestamps.push(now);
                if (timestamps.length > 10) timestamps.shift();
                
                heartIcon.classList.remove('beating');
                void heartIcon.offsetWidth;
                heartIcon.classList.add('beating');
                
                calculateBPM();
            }
        }
        
        if (smoothedData.length < bufferSize) {
             statusText.textContent = `Mengkalibrasi... (${Math.round((smoothedData.length/bufferSize)*100)}%)`;
        } else {
             statusText.textContent = "Mendeteksi denyut...";
        }

        requestAnimationFrame(processFrames);
    }

    // --- Fungsi Analisis & Visualisasi ---
    function applyMovingAverage() {
        if (rawData.length < movingAverageWindow) return;
        const lastIndex = rawData.length - 1;
        let sum = 0;
        for (let i = 0; i < movingAverageWindow; i++) {
            sum += rawData[lastIndex - i];
        }
        const average = sum / movingAverageWindow;
        smoothedData.push(average);
        if (smoothedData.length > bufferSize) smoothedData.shift();
    }

    function drawGraph() {
        gCtx.clearRect(0, 0, gCanvas.width, gCanvas.height);
        if (smoothedData.length < 2) return;

        const max = Math.max(...smoothedData);
        const min = Math.min(...smoothedData);
        const range = max - min;
        
        gCtx.strokeStyle = '#41e0b5';
        gCtx.lineWidth = 2;
        gCtx.beginPath();
        
        for (let i = 0; i < smoothedData.length; i++) {
            const x = (i / (bufferSize - 1)) * gCanvas.width;
            const y = gCanvas.height - ((smoothedData[i] - min) / range) * gCanvas.height;
            if (i === 0) {
                gCtx.moveTo(x, y);
            } else {
                gCtx.lineTo(x, y);
            }
        }
        gCtx.stroke();
    }

    function findPeak() {
        const data = smoothedData;
        if (data.length < 20) return false;
        
        const lastPoint = data[data.length - 1];
        const secondLastPoint = data[data.length - 2];
        
        const average = data.reduce((a, b) => a + b) / data.length;
        const threshold = average * 1.01; // Ambang batas yang lebih sensitif

        // Puncak terjadi saat sinyal mulai menurun setelah melewati ambang batas
        if (secondLastPoint > threshold && lastPoint < secondLastPoint) {
            // Cek apakah ini puncak tertinggi dalam rentang waktu singkat
            const lookback = data.slice(-20);
            if (secondLastPoint >= Math.max(...lookback)) {
                return true;
            }
        }
        return false;
    }

    function calculateBPM() {
        if (timestamps.length < 2) return;
        const intervals = [];
        for (let i = 1; i < timestamps.length; i++) {
            intervals.push(timestamps[i] - timestamps[i - 1]);
        }
        const averageInterval = intervals.reduce((a, b) => a + b) / intervals.length;
        const bpm = Math.round(60000 / averageInterval);
        if (bpm > 45 && bpm < 200) {
            bpmValue.textContent = bpm;
        }
    }

    // --- Mulai ---
    setupWebcam();
});