import CrowdCounter from './CrowdCounter'; // Notice it is just './' since it's in the same folder now!
import React, { useState, useEffect, useRef } from 'react'; // Added useRef
import axios from 'axios';


const styles = {
  container: {
    padding: '40px',
    fontFamily: "'Inter', sans-serif",
    background: 'radial-gradient(circle at top left, #1e293b, #0f172a)',
    minHeight: '100vh',
    color: '#f8fafc'
  },
  card: {
    background: 'rgba(30, 41, 59, 0.4)',
    backdropFilter: 'blur(16px) saturate(180%)',
    borderRadius: '20px',
    padding: '24px',
    border: '1px solid rgba(255, 255, 255, 0.08)',
    boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.3)',
    marginBottom: '20px',
    transition: 'all 0.3s ease'
  },
  input: {
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    border: '1px solid #334155',
    color: 'white',
    padding: '14px',
    borderRadius: '12px',
    outline: 'none',
    fontSize: '14px'
  },
  button: {
    padding: '12px 28px',
    borderRadius: '12px',
    border: 'none',
    fontWeight: '700',
    cursor: 'pointer',
    background: 'linear-gradient(135deg, #3b82f6 0%, #2563eb 100%)',
    color: 'white',
    boxShadow: '0 4px 14px 0 rgba(59, 130, 246, 0.39)',
    textTransform: 'uppercase',
    letterSpacing: '1px'
  },
  emergencyBtn: {
    background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
    boxShadow: '0 4px 14px 0 rgba(239, 68, 68, 0.39)'
  }
};

function App() {
  
  const [currentView, setCurrentView] = useState('missing'); // 'missing' or 'crowd'
  const [user, setUser] = useState(null);
  const [view, setView] = useState('login');
  const [reports, setReports] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [loginData, setLoginData] = useState({ username: '', password: '' });

  const [manualTask, setManualTask] = useState('');
  const [targetStaff, setTargetStaff] = useState('');
  const [pubDesc, setPubDesc] = useState('');
  const [pubImg, setPubImg] = useState(null);

  // --- AI SCAN STATES ---
  const [isScanning, setIsScanning] = useState(false);
  const videoRef = useRef(null);
  



  // --- AI SCAN LOGIC ---
  const startAIScan = async (targetImgUrl) => {
  try {
    setIsScanning(true);
    // 1. Start the camera
    const stream = await navigator.mediaDevices.getUserMedia({ video: {} });
    if (videoRef.current) videoRef.current.srcObject = stream;

    // 2. Set up the interval to send frames to Python
    const interval = setInterval(async () => {
      if (videoRef.current && !videoRef.current.paused) {
        // Create a snapshot from the video
        const canvas = document.createElement('canvas');
        canvas.width = videoRef.current.videoWidth;
        canvas.height = videoRef.current.videoHeight;
        canvas.getContext('2d').drawImage(videoRef.current, 0, 0);

        canvas.toBlob(async (blob) => {
          const formData = new FormData();
          formData.append('live_frame', blob);
          formData.append('target_url', targetImgUrl);

          try {
            // Talk to the Python AI Server
            const res = await axios.post('http://localhost:5001/ai/compare', formData);
            
            if (res.data.match) {
              alert(`🚨 MATCH FOUND! Confidence: ${res.data.score}%`);
              clearInterval(interval);
              stopScan();
            }
          } catch (err) {
            console.error("AI Server Error. Make sure ai_server.py is running!");
          }
        }, 'image/jpeg');
      }
    }, 2000); // Scans every 2 seconds

    // Store interval in a ref if you want to clear it on stopScan
    videoRef.current.aiInterval = interval; 

  } catch (err) {
    console.error("Scan Error:", err);
    stopScan();
  }
};


  const stopScan = () => {
  setIsScanning(false);
  if (videoRef.current?.aiInterval) {
    clearInterval(videoRef.current.aiInterval);
  }
  if (videoRef.current?.srcObject) {
    videoRef.current.srcObject.getTracks().forEach(track => track.stop());
  }
};

  useEffect(() => {
    if (user) loadData();
  }, [user]);

  useEffect(() => {
    if (user?.role === 'monitor') {
      const interval = setInterval(loadData, 5000);
      return () => clearInterval(interval);
    }
  }, [user]);

  const loadData = async () => {
    try {
      const rRes = await axios.get('http://localhost:5000/api/reports');
      setReports(rRes.data);
      if (user?.role === 'monitor') {
        const sRes = await axios.get('http://localhost:5000/api/users/staff');
        setStaffList(sRes.data);
      }
    } catch (err) { console.error("Data load error", err); }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    try {
      const res = await axios.post('http://localhost:5000/api/login', loginData);
      setUser(res.data);
    } catch (err) { alert("Login Failed: Check credentials"); }
  };

  const handleStatusUpdate = async (reportId, newStatus) => {
    try {
      await axios.patch(`http://localhost:5000/api/reports/${reportId}/status`, {
        status: newStatus
      });
      loadData();
    } catch (err) {
      console.error("Error updating status:", err);
      alert("Failed to notify Command Center.");
    }
  };

  const clearAllData = async () => {
    if (window.confirm("🚨 Delete all reports? This cannot be undone.")) {
      try {
        await axios.delete('http://localhost:5000/api/reports/clear-all');
        setReports([]);
        alert("All reports cleared.");
      } catch (err) { alert("Error clearing data."); }
    }
  };

  const handleManualAssign = async (e) => {
    e.preventDefault();
    if (!manualTask || !targetStaff) return alert("Select staff and enter task");
    await axios.post('http://localhost:5000/api/tasks/manual', { description: manualTask, assignedTo: targetStaff });
    setManualTask('');
    loadData();
    alert("Task Dispatched!");
  };

  const assignReport = async (id, staff) => {
    await axios.patch(`http://localhost:5000/api/reports/${id}/assign`, { staffUsername: staff });
    loadData();
  };

  const broadcast = async (id) => {
    await axios.patch(`http://localhost:5000/api/reports/${id}/broadcast`);
    loadData();
  };

  const handlePublicSubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData();
    fd.append('description', pubDesc);
    fd.append('photo', pubImg);
    await axios.post('http://localhost:5000/api/reports', fd);
    alert("Emergency Report Sent!");
    setPubDesc('');
    setPubImg(null);
  };

  if (view === 'public') {
    return (
      <div style={styles.container}>
        <div style={{ ...styles.card, maxWidth: '500px', margin: 'auto', textAlign: 'center' }}>
          <h2 style={{ color: '#3b82f6', marginBottom: '10px' }}>📡 Public Report</h2>
          <form onSubmit={handlePublicSubmit}>
            <textarea placeholder="Describe incident..." value={pubDesc} onChange={e => setPubDesc(e.target.value)} required style={{ ...styles.input, width: '100%', height: '120px', marginBottom: '20px', boxSizing: 'border-box' }} />
            <input type="file" onChange={e => setPubImg(e.target.files[0])} required style={{ marginBottom: '20px', display: 'block' }} />
            <button type="submit" style={{ ...styles.button, width: '100%', background: '#ef4444' }}>Submit Alert</button>
          </form>
          <button onClick={() => setView('login')} style={{ background: 'none', border: 'none', color: '#64748b', marginTop: '20px', cursor: 'pointer' }}>Back to Login</button>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div style={{ ...styles.container, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
        <div style={{ ...styles.card, width: '100%', maxWidth: '400px', textAlign: 'center' }}>
          <h1>Crowd<span style={{ color: '#3b82f6' }}>Guard</span></h1>
          <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
            <input type="text" placeholder="Username" style={styles.input} onChange={e => setLoginData({ ...loginData, username: e.target.value })} />
            <input type="password" placeholder="Password" style={styles.input} onChange={e => setLoginData({ ...loginData, password: e.target.value })} />
            <button type="submit" style={styles.button}>Login</button>
          </form>
          <button onClick={() => setView('public')} style={{ background: 'none', border: 'none', color: '#3b82f6', marginTop: '20px', cursor: 'pointer', fontWeight: 'bold' }}>Visitor? Submit Report</button>
        </div>
      </div>
    );
  }

  if (user.role === 'monitor') {
    return (
      <div style={styles.container}>
        <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '40px' }}>
          <div>
            <h1 style={{ fontSize: '32px', margin: 0, fontWeight: 800 }}>🛡️ CROWD<span style={{ color: '#3b82f6' }}>GUARD</span></h1>
            <p style={{ color: '#64748b', margin: 0, fontSize: '14px' }}>Surveillance & Dispatch Command</p>
          </div>
          <div style={{ display: 'flex', gap: '15px' }}>
            <button onClick={clearAllData} style={{ ...styles.button, background: 'rgba(239, 68, 68, 0.1)', border: '1px solid #ef4444', color: '#ef4444', padding: '8px 16px', fontSize: '12px' }}>Clear History</button>
            <button onClick={() => setUser(null)} style={{ ...styles.button, ...styles.emergencyBtn, padding: '8px 16px' }}>Logout</button>
          </div>
        </header>

        {/* 🟢 Navigation Toggles Placed Cleanly Below Header */}
        <div style={{ marginBottom: '20px', textAlign: 'center' }}>
          <button 
            onClick={() => setCurrentView('missing')} 
            style={{ padding: '10px 20px', marginRight: '10px', background: currentView === 'missing' ? '#4edf87' : '#1c2541', color: currentView === 'missing' ? '#000' : '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold' }}
          >
            🔍 Missing Person Scan
          </button>
          <button 
            onClick={() => setCurrentView('crowd')} 
            style={{ padding: '10px 20px', background: currentView === 'crowd' ? '#4edf87' : '#1c2541', color: currentView === 'crowd' ? '#000' : '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold' }}
          >
            👥 Crowd Monitor
          </button>
        </div>

        {/* 🟢 Dynamic View Condition - Controls what the admin sees */}
        {currentView === 'missing' ? (
          <div>
            {/* --- LIVE AI SCANNER FEED --- */}
            {isScanning && (
              <div style={{ ...styles.card, textAlign: 'center', border: '2px solid #ef4444' }}>
                <h3 style={{ color: '#ef4444' }}>📡 AI SURVEILLANCE ACTIVE</h3>
                <video ref={videoRef} autoPlay muted style={{ width: '100%', maxWidth: '600px', borderRadius: '15px' }} />
                <br />
                <button onClick={stopScan} style={{ ...styles.button, marginTop: '10px', background: '#334155' }}>Stop AI Camera</button>
              </div>
            )}

            <div style={styles.card}>
              <h4 style={{ marginTop: 0, color: '#94a3b8', textTransform: 'uppercase', fontSize: '12px' }}>Direct Dispatch</h4>
              <form onSubmit={handleManualAssign} style={{ display: 'flex', gap: '15px' }}>
                <input style={{ ...styles.input, flex: 3 }} placeholder="Type duty instructions..." value={manualTask} onChange={e => setManualTask(e.target.value)} />
                <select style={{ ...styles.input, flex: 1 }} value={targetStaff} onChange={e => setTargetStaff(e.target.value)}>
                  <option value="">Select Staff...</option>
                  {staffList.map(s => <option key={s.username} value={s.username}>{s.username}</option>)}
                </select>
                <button type="submit" style={styles.button}>Assign</button>
              </form>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '20px' }}>
              {reports.map(r => (
                <div key={r._id} style={styles.card}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '15px' }}>
                    <div style={{ display: 'flex', gap: '5px' }}>
                      <span style={{ backgroundColor: r.isBroadcast ? '#7f1d1d' : '#1e293b', color: r.isBroadcast ? '#f87171' : '#3b82f6', padding: '4px 10px', borderRadius: '4px', fontSize: '10px', fontWeight: 'bold' }}>
                        {r.isBroadcast ? '🚨 EMERGENCY' : '📡 INCOMING'}
                      </span>
                      {r.status === 'Received' && <span style={{ backgroundColor: '#1e3a8a', color: '#60a5fa', padding: '4px 10px', borderRadius: '4px', fontSize: '10px', fontWeight: 'bold' }}>✔ RECEIVED</span>}
                      {r.status === 'Resolved' && <span style={{ backgroundColor: '#064e3b', color: '#10b981', padding: '4px 10px', borderRadius: '4px', fontSize: '10px', fontWeight: 'bold' }}>✅ RESOLVED</span>}
                    </div>
                    <span style={{ color: '#64748b', fontSize: '11px' }}>{new Date(r.timestamp).toLocaleTimeString()}</span>
                  </div>
                  <p style={{ fontSize: '15px', lineHeight: '1.5', marginBottom: '15px' }}>{r.description}</p>
                  
                  {r.photoPath && (
                    <>
                      <img src={`http://localhost:5000${r.photoPath}`} width="100%" style={{ borderRadius: '8px', marginBottom: '15px' }} alt="evidence" />
                      <button 
                        onClick={() => startAIScan(`http://localhost:5000${r.photoPath}`)}
                        style={{ ...styles.button, width: '100%', background: '#8b5cf6', fontSize: '12px', marginBottom: '15px' }}
                      >
                        🔍 AI Search From Camera
                      </button>
                    </>
                  )}

                  <div style={{ display: 'flex', gap: '10px', borderTop: '1px solid #334155', paddingTop: '15px' }}>
                    <select style={{ ...styles.input, flex: 1, padding: '8px' }} onChange={(e) => assignReport(r._id, e.target.value)}>
                      <option>Assign...</option>
                      {staffList.map(s => <option key={s.username} value={s.username}>{s.username}</option>)}
                    </select>
                    <button onClick={() => broadcast(r._id)} style={{ ...styles.button, backgroundColor: '#dc2626', fontSize: '11px', padding: '8px' }}>Broadcast</button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          /* 🟢 Switches view entirely to show the component when toggled */
          <CrowdCounter />
        )}
      </div>
    );
  }

  if (user.role === 'staff') {
    const myDuties = reports.filter(r => r.assignedTo === user.username || r.isBroadcast);
    return (
      <div style={styles.container}>
        <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '30px' }}>
          <div><h1>👤 Staff Portal</h1><p style={{ color: '#3b82f6', margin: 0 }}>{user.username}</p></div>
          <button onClick={() => setUser(null)} style={{ ...styles.button, backgroundColor: '#ef4444' }}>Logout</button>
        </header>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '20px' }}>
          {myDuties.map(r => (
            <div key={r._id} style={{ ...styles.card, borderLeft: r.isBroadcast ? '4px solid #ef4444' : '4px solid #3b82f6' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
                <span style={{ color: '#64748b', fontSize: '12px' }}>📍 {r.zone || 'General Area'}</span>
                <span style={{ color: r.status === 'Resolved' ? '#10b981' : r.status === 'Received' ? '#60a5fa' : '#f59e0b', fontSize: '12px', fontWeight: 'bold' }}>
                  {(r.status || 'Pending').toUpperCase()}
                </span>
              </div>
              <p style={{ fontSize: '15px', lineHeight: '1.5' }}>{r.description}</p>
              {r.photoPath && <img src={`http://localhost:5000${r.photoPath}`} width="100%" style={{ borderRadius: '8px', marginTop: '10px' }} alt="task" />}
              {r.status !== 'Resolved' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '15px' }}>
                  {r.status !== 'Received' && (
                    <button onClick={() => handleStatusUpdate(r._id, 'Received')} style={{ ...styles.button, width: '100%', background: '#3b82f6' }}>
                      ✔ Acknowledge Receipt
                    </button>
                  )}
                  <button onClick={() => handleStatusUpdate(r._id, 'Resolved')} style={{ ...styles.button, width: '100%', background: '#10b981' }}>
                    ✅ Issue Resolved
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }
}

export default App;