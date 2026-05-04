
import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';

function App() {
  const [file, setFile] = useState(null);
  const [fileName, setFileName] = useState("");
  const [status, setStatus] = useState("");
  const [history, setHistory] = useState([]);
  const [signingId, setSigningId] = useState(null); 

  const canvasRef = useRef(null);
  const [isDrawing, setIsDrawing] = useState(false);

  const fetchHistory = async () => {
    try {
      const res = await axios.get("http://localhost:8000/history");
      setHistory(res.data);
    } catch (err) {
      console.error("Failed to fetch history:", err);
    }
  };

  useEffect(() => {
    fetchHistory();
  }, []);

  const handleFileChange = (e) => {
    const selectedFile = e.target.files[0];
    if (selectedFile) {
      setFile(selectedFile);
      setFileName(selectedFile.name);
      setStatus(`File selected: ${selectedFile.name}`);
    }
  };

  const runEvaluation = async () => {
    if (!file) return;
    setStatus("AI is analyzing... please wait.");
    const formData = new FormData();
    formData.append("file", file);
    try {
      await axios.post("http://localhost:8000/evaluate", formData, {
        headers: { "Content-Type": "multipart/form-data" }
      });
      fetchHistory(); 
      setStatus("✅ Evaluation complete.");
    } catch (error) {
      setStatus("❌ Connection Failed.");
    }
  };

  const startDrawing = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const ctx = canvas.getContext("2d");
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.strokeStyle = "black";
    ctx.beginPath();
    ctx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
    setIsDrawing(true);
  };

  const draw = (e) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const ctx = canvas.getContext("2d");
    ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
    ctx.stroke();
  };

  const saveSignature = async () => {
    const signatureImage = canvasRef.current.toDataURL('image/png');
    try {
      await axios.post(`http://localhost:8000/sign-nda/${signingId}`, {
        signature: signatureImage
      });
      setSigningId(null);
      fetchHistory();
      alert("NDA Signed and PDF Generated!");
    } catch (err) {
      alert("Signature Error: Check backend.");
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 p-8 font-sans text-slate-900">
      <div className="max-w-4xl mx-auto mb-10 text-center">
        <h1 className="text-3xl font-extrabold text-slate-800">Internship AI Manager</h1>
        <p className="text-slate-500 text-lg">Intake & Evaluation Automation</p>
      </div>

      <div className="max-w-4xl mx-auto bg-white rounded-2xl shadow-md border border-slate-200 p-10 text-center mb-12">
        <h2 className="text-xl font-semibold mb-4">Evaluate New Referral</h2>
        <label htmlFor="file-upload" className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-xl py-12 px-6 cursor-pointer hover:border-blue-400 hover:bg-slate-50 transition-all">
          <span className="text-lg font-medium text-slate-700">{fileName || "Click to select a resume"}</span>
          <input id="file-upload" type="file" className="hidden" accept=".pdf" onChange={handleFileChange} />
        </label>
        <p className="mt-4 text-sm text-blue-600 font-medium">{status}</p>
        {fileName && (
          <button onClick={runEvaluation} className="mt-8 w-full bg-blue-600 text-white font-bold py-3 rounded-xl hover:bg-blue-700 transition-all shadow-lg">
            Run AI Evaluation
          </button>
        )}
      </div>

      <div className="max-w-4xl mx-auto">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-xl font-bold text-slate-800">Recent Evaluations</h3>
          <button onClick={fetchHistory} className="text-sm text-blue-600 font-semibold hover:underline">Refresh List</button>
        </div>
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          <table className="w-full text-left">
            <thead className="bg-slate-50 border-b">
              <tr>
                <th className="p-4 font-semibold text-slate-600">Candidate/File</th>
                <th className="p-4 font-semibold text-slate-600">Score</th>
                <th className="p-4 font-semibold text-slate-600">Date</th>
                <th className="p-4 font-semibold text-slate-600">Status</th>
              </tr>
            </thead>
            <tbody>
              {history.length > 0 ? (
                [...history].reverse().map((item) => (
                  <tr key={item.id} className="border-b hover:bg-slate-50 transition-colors">
                    <td className="p-4 font-medium text-slate-700">{item.filename}</td>
                    <td className="p-4 text-center">
                      <span className="px-3 py-1 rounded-full text-xs font-bold bg-blue-100 text-blue-700">
                        {item.score}%
                      </span>
                    </td>
                    <td className="p-4 text-slate-500 text-sm">{item.date}</td>
                    <td className="p-4">
                      {item.status === "Completed" ? (
                        <button onClick={() => setSigningId(item.id)} className="text-blue-600 font-bold hover:underline">Sign NDA</button>
                      ) : (
                        <div className="flex flex-col items-start gap-1">
                          <span className="text-green-600 font-bold">✅ {item.status}</span>
                          <a href={`http://localhost:8000/signed_nda_${item.id}.pdf`} target="_blank" rel="noreferrer" className="text-xs text-blue-500 hover:underline font-medium">
                            View Signed PDF
                          </a>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr><td colSpan="4" className="p-10 text-center text-slate-400 italic">No evaluations yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {signingId && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white p-8 rounded-2xl max-w-md w-full shadow-2xl text-center">
            <h3 className="text-xl font-bold mb-4">Sign Your Agreement</h3>
            <div className="border-2 border-slate-200 rounded-lg bg-white mb-6 overflow-hidden shadow-inner flex justify-center">
              <canvas 
                ref={canvasRef}
                width={350}
                height={150}
                onMouseDown={startDrawing}
                onMouseMove={draw}
                onMouseUp={() => setIsDrawing(false)}
                onMouseLeave={() => setIsDrawing(false)}
                className="cursor-crosshair bg-slate-50"
              />
            </div>
            <div className="flex gap-4">
              <button onClick={() => setSigningId(null)} className="flex-1 py-2 border border-slate-300 rounded-xl font-medium text-slate-600 hover:bg-slate-50">Cancel</button>
              <button onClick={saveSignature} className="flex-1 py-2 bg-blue-600 text-white rounded-xl font-bold shadow-md hover:bg-blue-700">Confirm Signature</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
