import React, { useRef, useState, useEffect } from 'react';

const CrowdCounter = () => {
    const videoRef = useRef(null);
    const canvasRef = useRef(null);
    const [count, setCount] = useState(0);
    const [isMonitoring, setIsMonitoring] = useState(false);

    // Start Admin Webcam Stream
    const startCamera = async () => {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 } });
            if (videoRef.current) {
                videoRef.current.srcObject = stream;
                setIsMonitoring(true);
            }
        } catch (err) {
            console.error("Webcam access denied:", err);
        }
    };

    // Stop Admin Webcam Stream
    const stopCamera = () => {
        if (videoRef.current && videoRef.current.srcObject) {
            const tracks = videoRef.current.srcObject.getTracks();
            tracks.forEach(track => track.stop());
            videoRef.current.srcObject = null;
            setIsMonitoring(false);
        }
    };

    useEffect(() => {
        let intervalId;

        if (isMonitoring) {
            intervalId = setInterval(() => {
                if (!videoRef.current || !canvasRef.current) return;

                const video = videoRef.current;
                const canvas = canvasRef.current;
                const context = canvas.getContext('2d');

                // Draw current frame to hidden canvas
                context.drawImage(video, 0, 0, canvas.width, canvas.height);

                // Convert frame matrix to blob binary data
                canvas.toBlob((blob) => {
                    if (!blob) return;

                    const formData = new FormData();
                    formData.append('live_frame', blob, 'crowd_frame.jpg');

                    // Send to your Python production endpoint
                    fetch('http://127.0.0.1:5001/ai/count-crowd', {
                        method: 'POST',
                        body: formData
                    })
                    .then(res => res.json())
                    .then(data => {
                        if (data.success) {
                            setCount(data.count); // Update the live number in UI instantly
                        }
                    })
                    .catch(err => console.error("Crowd analysis server communication dropped:", err));
                }, 'image/jpeg', 0.7);

            }, 2000); // Analyzes the room crowd density every 2 seconds
        }

        return () => clearInterval(intervalId);
    }, [isMonitoring]);

    return (
        <div style={{ padding: '20px', color: '#fff', background: '#0b132b', borderRadius: '12px', textAlign: 'center', maxWidth: '700px', margin: '20px auto' }}>
            <h2>👥 Real-Time Crowd Monitor</h2>
            <p>Live Headcount Analytics for Dispatch Security</p>
            
            <div style={{ margin: '20px 0', padding: '15px', background: '#1c2541', borderRadius: '8px' }}>
                <h1 style={{ fontSize: '4rem', color: '#4edf87', margin: 0 }}>{count}</h1>
                <p style={{ color: '#a5a1b8', textTransform: 'uppercase', letterSpacing: '2px' }}>People Detected in Area</p>
            </div>

            <div style={{ position: 'relative', display: 'inline-block', borderRadius: '8px', overflow: 'hidden', background: '#000', width: '640px', height: '480px' }}>
                <video ref={videoRef} autoPlay playsInline width="640" height="480" style={{ display: isMonitoring ? 'block' : 'none' }} />
                {!isMonitoring && <div style={{ width: '640px', height: '480px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#65627a' }}>Camera Offline</div>}
            </div>

            <canvas ref={canvasRef} width="640" height="480" style={{ display: 'none' }} />

            <div style={{ marginTop: '20px' }}>
                {!isMonitoring ? (
                    <button onClick={startCamera} style={{ padding: '12px 24px', background: '#4edf87', color: '#000', border: 'none', borderRadius: '6px', fontWeight: 'bold', cursor: 'pointer' }}>
                        🟢 Start Crowd Scan
                    </button>
                ) : (
                    <button onClick={stopCamera} style={{ padding: '12px 24px', background: '#ff3366', color: '#fff', border: 'none', borderRadius: '6px', fontWeight: 'bold', cursor: 'pointer' }}>
                        🔴 Stop Surveillance
                    </button>
                )}
            </div>
        </div>
    );
};

export default CrowdCounter;