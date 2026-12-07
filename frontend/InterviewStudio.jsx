import {
  FaceDetector,
  FilesetResolver
} from "@mediapipe/tasks-vision";
import { useEffect, useRef, useState } from "react";
import "./InterviewStudio.css";

const API = "http://127.0.0.1:8000";

function InterviewStudio() {
  const [mode, setMode] = useState("dashboard");
  const [type, setType] = useState("AI Mock Interview");

  const [category, setCategory] = useState("Technical");
  const [company, setCompany] = useState("General");
  const [role, setRole] = useState("Software Developer");
  const [difficulty, setDifficulty] = useState("Medium");
  const [resumeText, setResumeText] = useState("");

  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState([]);
  const [current, setCurrent] = useState(0);
  const [answer, setAnswer] = useState("");

  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [cameraOn, setCameraOn] = useState(false);
  const [faceCount, setFaceCount] = useState(0);
  const [warnings, setWarnings] = useState([]);
  const [timeLeft, setTimeLeft] = useState(1800);

  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const detectorRef = useRef(null);
  const warningTimes = useRef({});

  const features = [
    {
      icon: "🎯",
      title: "AI Mock Interview",
      description: "Practice one-on-one interviews with AI-generated questions and answer feedback."
    },
    {
      icon: "⏱️",
      title: "Mock Tests",
      description: "Take timed aptitude, technical and coding assessments with camera monitoring."
    },
    {
      icon: "🏢",
      title: "Company Preparation",
      description: "Prepare for company-specific roles using AI-generated practice questions."
    },
    {
      icon: "📄",
      title: "Resume-Based Questions",
      description: "Generate interview questions based on your resume, projects and skills."
    },
    {
      icon: "📊",
      title: "Interview Reports",
      description: "Review your performance, scores, strengths and areas for improvement."
    }
  ];

  const addWarning = (message) => {
    const now = Date.now();

    // Avoid repeated identical warnings every few seconds
    if (now - (warningTimes.current[message] || 0) < 10000) return;

    warningTimes.current[message] = now;

    setWarnings(old => [
      ...old,
      {
        message,
        time: new Date().toLocaleTimeString()
      }
    ]);
  };

  // Attach existing camera stream to whichever video is currently displayed
  useEffect(() => {
    if (videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => {});
    }
  }, [mode, cameraOn]);

  // Stop camera and detector when component is closed
  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach(track => track.stop());
      detectorRef.current?.close();
    };
  }, []);

  // Camera face monitoring during mock tests
  useEffect(() => {
    if (mode !== "session" || type !== "Mock Tests" || !cameraOn) return;

    let timer;

    async function monitor() {
      try {
        if (!detectorRef.current) {
          const vision = await FilesetResolver.forVisionTasks(
            "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm"
          );

          detectorRef.current = await FaceDetector.createFromOptions(
            vision,
            {
              baseOptions: {
                modelAssetPath:
                  "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite"
              },
              runningMode: "VIDEO"
            }
          );
        }

        timer = setInterval(() => {
          const video = videoRef.current;

          if (!video || video.readyState < 2) return;

          const result = detectorRef.current.detectForVideo(
            video,
            performance.now()
          );

          const count = result.detections.length;
          setFaceCount(count);

          if (count === 0) addWarning("No face detected");
          if (count > 1) addWarning("Multiple faces detected");
        }, 3000);
      } catch (err) {
        setError("AI face detection could not start. Check your internet connection.");
      }
    }

    monitor();

    return () => clearInterval(timer);
  }, [mode, type, cameraOn]);

  // Tab-switch monitoring during mock tests
  useEffect(() => {
    if (mode !== "session" || type !== "Mock Tests") return;

    const handleVisibility = () => {
      if (document.hidden) {
        addWarning("Test tab switched or hidden");
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [mode, type]);

  // Timed mock test: 30 minutes
  useEffect(() => {
    if (mode !== "session" || type !== "Mock Tests") return;

    const interval = setInterval(() => {
      setTimeLeft(old => {
        if (old <= 1) {
          clearInterval(interval);
          finishTest();
          return 0;
        }
        return old - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [mode, type]);

  const startCamera = async () => {
    try {
      setError("");

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "user",
          width: 640,
          height: 480
        },
        audio: false
      });

      streamRef.current = stream;

      stream.getVideoTracks()[0].addEventListener("ended", () => {
        setCameraOn(false);
        addWarning("Camera disconnected");
      });

      setCameraOn(true);
    } catch (err) {
      setError("Camera permission is required for Mock Tests.");
    }
  };

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;

    detectorRef.current?.close();
    detectorRef.current = null;

    setCameraOn(false);
  };

  const openFeature = (title) => {
    setType(title);
    setCategory(
      title === "AI Mock Interview" ? "Mixed" :
      title === "Mock Tests" ? "Technical" :
      title === "Company Preparation" ? "Technical" :
      title === "Resume-Based Questions" ? "Resume-Based" : "Mixed"
    );
    setReport(null);
    setError("");
    setMode("setup");
  };

  const generateQuestions = async () => {
    if (type === "Resume-Based Questions" && !resumeText.trim()) {
      setError("Please paste your resume content first.");
      return;
    }

    if (type === "Mock Tests" && !cameraOn) {
      setError("Camera permission is mandatory for Mock Tests.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const response = await fetch(`${API}/api/interview/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type,
          category,
          company,
          role,
          difficulty,
          resume_text: resumeText,
          count: 5
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Question generation failed");
      }

      setQuestions(data.questions);
      setAnswers([]);
      setCurrent(0);
      setAnswer("");
      setWarnings([]);
      warningTimes.current = {};
      setTimeLeft(1800);
      setMode("session");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const submitAnswer = () => {
    if (!answer.trim()) {
      setError("Please enter your answer.");
      return;
    }

    const updated = [
      ...answers,
      {
        question: questions[current].question,
        answer,
        expected_answer: questions[current].expected_answer || ""
      }
    ];

    setAnswers(updated);
    setAnswer("");
    setError("");

    if (current + 1 < questions.length) {
      setCurrent(current + 1);
    } else {
      finishTest(updated);
    }
  };

  const finishTest = async (finalAnswers = answers) => {
    if (finalAnswers.length === 0) {
      setError("No answers submitted.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(`${API}/api/interview/evaluate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          answers: finalAnswers,
          warnings,
          type,
          category,
          company,
          role
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Report generation failed");
      }

      setReport(data);
      setMode("report");
      stopCamera();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const formatTime = (seconds) => {
    const minutes = Math.floor(seconds / 60);
    const remaining = seconds % 60;
    return `${minutes}:${String(remaining).padStart(2, "0")}`;
  };

  return (
    <div className="interview-studio">

      <header className="interview-header">
        <div>
          <p className="interview-label">CAREER DEVELOPMENT</p>
          <h1>AI Interview Studio</h1>
          <p>
            Practice interviews, test your skills and prepare
            confidently for placements.
          </p>
        </div>
        <div className="interview-header-icon">🎓</div>
      </header>

      {mode === "dashboard" && (
        <>
          <section className="interview-welcome">
            <div>
              <h2>Your Next Interview Starts Here</h2>
              <p>
                Build confidence through structured interview practice
                and personalized AI preparation.
              </p>
            </div>
          </section>

          <section className="interview-section">
            <h2>Interview Preparation Tools</h2>
            <p className="interview-subtitle">
              Choose a preparation module to get started.
            </p>

            <div className="interview-grid">
              {features.map(feature => (
                <article className="interview-card" key={feature.title}>
                  <div className="interview-card-icon">{feature.icon}</div>
                  <h3>{feature.title}</h3>
                  <p>{feature.description}</p>

                  <button onClick={() => openFeature(feature.title)}>
                    Explore Module →
                  </button>
                </article>
              ))}
            </div>
          </section>
        </>
      )}

      {mode === "setup" && (
        <section className="setup-panel">
          <button onClick={() => setMode("dashboard")}>← Back</button>

          <h2>{type}</h2>
          <p>Configure your AI practice session.</p>

          <label>Interview Category</label>
          <select value={category} onChange={e => setCategory(e.target.value)}>
            <option>Technical</option>
            <option>HR</option>
            <option>Mixed</option>
            <option>Aptitude</option>
            <option>Resume-Based</option>
          </select>

          <label>Company</label>
          <input
            value={company}
            onChange={e => setCompany(e.target.value)}
            placeholder="Infosys, Zoho, Amazon..."
          />

          <label>Job Role</label>
          <input
            value={role}
            onChange={e => setRole(e.target.value)}
          />

          <label>Difficulty</label>
          <select value={difficulty} onChange={e => setDifficulty(e.target.value)}>
            <option>Easy</option>
            <option>Medium</option>
            <option>Hard</option>
          </select>

          {type === "Resume-Based Questions" && (
            <>
              <label>Paste Resume Content</label>
              <textarea
                value={resumeText}
                onChange={e => setResumeText(e.target.value)}
                placeholder="Paste your resume text here..."
                rows={8}
              />
            </>
          )}

          {type === "Mock Tests" && (
            <div className="camera-panel">
              <h3>Mandatory Camera Verification</h3>
              <video ref={videoRef} autoPlay muted playsInline />

              <p>{cameraOn ? "Camera connected" : "Camera permission required"}</p>

              {!cameraOn && (
                <button onClick={startCamera}>Enable Camera</button>
              )}

              {cameraOn && (
                <button onClick={stopCamera}>Turn Off Camera</button>
              )}
            </div>
          )}

          {error && <p className="error-message">{error}</p>}

          <button
            disabled={loading || (type === "Mock Tests" && !cameraOn)}
            onClick={generateQuestions}
          >
            {loading ? "Generating Questions..." : "Start AI Session →"}
          </button>
        </section>
      )}

      {mode === "session" && (
        <section className="session-layout">
          <div className="session-main">
            <button onClick={() => {
              stopCamera();
              setMode("dashboard");
            }}>
              ← Exit Session
            </button>

            <h2>{type}</h2>

            {type === "Mock Tests" && (
              <h3>Time Remaining: {formatTime(timeLeft)}</h3>
            )}

            <p>Question {current + 1} of {questions.length}</p>

            <div className="question-box">
              {questions[current]?.question}
            </div>

            <textarea
              rows={7}
              value={answer}
              onChange={e => setAnswer(e.target.value)}
              placeholder="Type your answer here..."
            />

            {error && <p className="error-message">{error}</p>}

            <button disabled={loading} onClick={submitAnswer}>
              {current + 1 === questions.length
                ? "Submit and Generate Report"
                : "Submit Answer →"}
            </button>
          </div>

          {type === "Mock Tests" && (
            <aside className="monitor-panel">
              <h3>AI Test Monitoring</h3>
              <video ref={videoRef} autoPlay muted playsInline />
              <p>Camera: {cameraOn ? "Active" : "Disconnected"}</p>
              <p>Faces detected: {faceCount}</p>
              <p>Activity flags: {warnings.length}</p>

              {warnings.slice(-5).map((w, i) => (
                <p key={i}>{w.time}: {w.message}</p>
              ))}
            </aside>
          )}
        </section>
      )}

      {mode === "report" && report && (
        <section className="report-panel">
          <h2>AI Interview Performance Report</h2>

          <div className="score-card">
            <h3>Overall Score</h3>
            <strong>{report.overall_score}/100</strong>
          </div>

          <h3>Performance Summary</h3>
          <p>{report.summary}</p>

          <h3>Strengths</h3>
          <ul>
            {report.strengths?.map((item, i) => <li key={i}>{item}</li>)}
          </ul>

          <h3>Areas for Improvement</h3>
          <ul>
            {report.improvements?.map((item, i) => <li key={i}>{item}</li>)}
          </ul>

          <h3>AI Feedback</h3>
          <p>{report.feedback}</p>

          <h3>Camera Monitoring Observations</h3>
          <p>
            {report.proctoring_observations?.join(", ") || "No observations"}
          </p>

          <button onClick={() => {
            setReport(null);
            setMode("dashboard");
          }}>
            Back to Interview Studio
          </button>
        </section>
      )}

      {loading && <p>AI is processing your request...</p>}

    </div>
  );
}

export default InterviewStudio;