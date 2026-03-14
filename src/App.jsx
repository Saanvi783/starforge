import { Canvas, useFrame, useThree } from "@react-three/fiber"
import { OrbitControls, Stars, Html, Line } from "@react-three/drei"
import { EffectComposer, Bloom } from "@react-three/postprocessing"
import { useEffect, useState, useRef, useMemo, useCallback } from "react"
import * as THREE from "three"

/* ---------- Constants ---------- */

const languageColors = {
  JavaScript: "#facc15",
  Python:     "#22c55e",
  HTML:       "#f97316",
  Java:       "#ef4444",
  TypeScript: "#3b82f6",
  CSS:        "#a855f7",
  Go:         "#06b6d4",
  Rust:       "#fb923c",
  Ruby:       "#f43f5e",
  "C++":      "#ec4899",
  C:          "#64748b",
  Swift:      "#f97316",
}

const UNKNOWN_COLOR = "#9ca3af"

/* ---------- Helpers ---------- */

function generateGalaxy(count = 300) {
  const stars = []
  const arms = 5
  for (let i = 0; i < count; i++) {
    const arm = i % arms
    const t = (i / count)
    const radius = 4 + t * 32
    const angle = t * Math.PI * 8 + (arm / arms) * Math.PI * 2
    const spread = Math.random() * (1 + t * 2)
    const x = Math.cos(angle) * radius + (Math.random() - 0.5) * spread
    const z = Math.sin(angle) * radius + (Math.random() - 0.5) * spread
    const y = (Math.random() - 0.5) * 3
    stars.push([x, y, z])
  }
  return stars
}

/* ---------- Pulsing RepoStar ---------- */

function RepoStar({ repo, position, selected, onSelect, filtered }) {
  const meshRef  = useRef()
  const ringRef  = useRef()
  const { camera } = useThree()
  const [hovered, setHovered] = useState(false)
  const color = languageColors[repo.language] || UNKNOWN_COLOR
  const baseSize = THREE.MathUtils.clamp(0.3 + Math.log1p(repo.stargazers_count) * 0.12, 0.3, 1.4)

  useFrame(({ clock }) => {
    if (!meshRef.current) return
    const t = clock.getElapsedTime()
    const dist = camera.position.distanceTo(meshRef.current.position)
    const scale = THREE.MathUtils.clamp(7 / dist, 0.5, 2.5)
    meshRef.current.scale.setScalar(scale)

    // pulse ring
    if (ringRef.current) {
      const pulse = 1 + Math.sin(t * 2 + position[0]) * 0.15
      ringRef.current.scale.setScalar(scale * pulse * 1.6)
      ringRef.current.material.opacity = filtered ? 0.08 : (hovered || selected ? 0.5 : 0.18)
    }

    // dim filtered repos
    if (meshRef.current.material) {
      meshRef.current.material.opacity = filtered ? 0.15 : 1
    }
  })

  return (
    <group position={position}>
      {/* Glow ring */}
      <mesh ref={ringRef}>
        <ringGeometry args={[baseSize * 1.1, baseSize * 1.4, 32]} />
        <meshBasicMaterial color={color} transparent opacity={0.18} side={THREE.DoubleSide} />
      </mesh>

      {/* Star core */}
      <mesh
        ref={meshRef}
        onPointerOver={e => { e.stopPropagation(); setHovered(true); document.body.style.cursor = "pointer" }}
        onPointerOut={() => { setHovered(false); document.body.style.cursor = "default" }}
        onClick={e => { e.stopPropagation(); onSelect(repo) }}
      >
        <sphereGeometry args={[baseSize, 16, 16]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={hovered || selected ? 3 : 1.2}
          transparent
        />
      </mesh>

      {/* Hover label */}
      {hovered && !selected && (
        <Html distanceFactor={18} style={{ pointerEvents: "none" }}>
          <div style={{
            background: "rgba(0,0,0,0.85)", backdropFilter: "blur(8px)",
            border: `1px solid ${color}55`, borderRadius: 8,
            padding: "6px 12px", whiteSpace: "nowrap",
            fontSize: 12, color: "white", fontFamily: "monospace"
          }}>
            <div style={{ fontWeight: "bold", color, marginBottom: 2 }}>{repo.name}</div>
            <div style={{ color: "#94a3b8", fontSize: 11 }}>
              ⭐ {repo.stargazers_count} · 🍴 {repo.forks_count}
            </div>
          </div>
        </Html>
      )}
    </group>
  )
}

/* ---------- Constellation Lines ---------- */

function Constellations({ repos, positions, activeLanguage }) {
  const lines = useMemo(() => {
    const result = []
    const grouped = {}
    repos.forEach((r, i) => {
      const lang = r.language || "Unknown"
      if (!grouped[lang]) grouped[lang] = []
      grouped[lang].push(i)
    })
    Object.entries(grouped).forEach(([lang, indices]) => {
      if (indices.length < 2) return
      const color = languageColors[lang] || UNKNOWN_COLOR
      for (let k = 0; k < indices.length - 1; k++) {
        const a = positions[indices[k]]
        const b = positions[indices[k + 1]]
        if (a && b) result.push({ points: [a, b], color, lang })
      }
    })
    return result
  }, [repos, positions])

  return (
    <>
      {lines.map((l, i) => (
        <Line
          key={i}
          points={l.points}
          color={l.color}
          lineWidth={0.4}
          transparent
          opacity={activeLanguage && activeLanguage !== l.lang ? 0.03 : 0.12}
        />
      ))}
    </>
  )
}

/* ---------- Cinematic Intro Camera ---------- */

function CinematicIntro({ done, onDone }) {
  const { camera } = useThree()
  const t = useRef(0)

  useFrame((_, delta) => {
    if (done) return
    t.current += delta * 0.4
    const progress = Math.min(t.current, 1)
    const ease = 1 - Math.pow(1 - progress, 3)
    camera.position.set(
      THREE.MathUtils.lerp(0, 50, ease),
      THREE.MathUtils.lerp(80, 20, ease),
      THREE.MathUtils.lerp(0, 50, ease)
    )
    camera.lookAt(0, 0, 0)
    if (progress >= 1) onDone()
  })
  return null
}

/* ---------- Fly Camera ---------- */

function FlyCamera() {
  const { camera } = useThree()
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime()
    const tx = Math.sin(t * 0.13) * 45
    const tz = Math.cos(t * 0.13) * 45
    const ty = Math.sin(t * 0.08) * 12
    camera.position.x += (tx - camera.position.x) * 0.018
    camera.position.y += (ty - camera.position.y) * 0.018
    camera.position.z += (tz - camera.position.z) * 0.018
    camera.lookAt(0, 0, 0)
  })
  return null
}

/* ---------- Galaxy Slow Rotation ---------- */

function GalaxyGroup({ children }) {
  const groupRef = useRef()
  useFrame(({ clock }) => {
    if (groupRef.current) {
      groupRef.current.rotation.y = clock.getElapsedTime() * 0.015
    }
  })
  return <group ref={groupRef}>{children}</group>
}

/* ---------- Stats Panel ---------- */

function StatsPanel({ repos, activeLanguage, setActiveLanguage }) {
  const langStats = useMemo(() => {
    const counts = {}
    repos.forEach(r => {
      const l = r.language || "Other"
      counts[l] = (counts[l] || 0) + 1
    })
    return Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 8)
  }, [repos])

  const topRepos = useMemo(() =>
    [...repos].sort((a, b) => b.stargazers_count - a.stargazers_count).slice(0, 5),
  [repos])

  return (
    <div style={{
      position: "absolute", right: 16, top: 16, bottom: 16,
      width: 240, display: "flex", flexDirection: "column", gap: 12,
      pointerEvents: "all"
    }}>
      {/* Language breakdown */}
      <div style={panelStyle}>
        <div style={panelTitle}>LANGUAGES</div>
        {langStats.map(([lang, count]) => {
          const color = languageColors[lang] || UNKNOWN_COLOR
          const pct = Math.round((count / repos.length) * 100)
          const active = activeLanguage === lang
          return (
            <div key={lang}
              onClick={() => setActiveLanguage(active ? null : lang)}
              style={{
                cursor: "pointer", marginBottom: 8,
                opacity: activeLanguage && !active ? 0.4 : 1,
                transition: "opacity 0.2s"
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 3, fontSize: 11 }}>
                <span style={{ color, fontWeight: active ? "bold" : "normal" }}>{lang}</span>
                <span style={{ color: "#64748b" }}>{count}</span>
              </div>
              <div style={{ background: "#1e293b", borderRadius: 4, height: 4, overflow: "hidden" }}>
                <div style={{
                  width: `${pct}%`, height: "100%",
                  background: color,
                  borderRadius: 4,
                  transition: "width 0.5s ease",
                  boxShadow: active ? `0 0 6px ${color}` : "none"
                }} />
              </div>
            </div>
          )
        })}
      </div>

      {/* Top repos */}
      <div style={panelStyle}>
        <div style={panelTitle}>TOP REPOS ⭐</div>
        {topRepos.map(r => (
          <div key={r.id}
            onClick={() => window.open(r.html_url, "_blank")}
            style={{
              cursor: "pointer", padding: "6px 0",
              borderBottom: "1px solid #1e293b",
              fontSize: 11
            }}
          >
            <div style={{ color: languageColors[r.language] || "#60a5fa", fontWeight: "bold", marginBottom: 2 }}>
              {r.name}
            </div>
            <div style={{ color: "#64748b" }}>
              ⭐ {r.stargazers_count} · 🍴 {r.forks_count}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

const panelStyle = {
  background: "rgba(2,8,23,0.85)", backdropFilter: "blur(12px)",
  border: "1px solid #1e293b", borderRadius: 10,
  padding: "14px 16px", fontSize: 12, color: "#e2e8f0"
}
const panelTitle = {
  fontSize: 10, letterSpacing: 2, color: "#475569",
  marginBottom: 10, textTransform: "uppercase"
}

/* ---------- Repo Detail Card ---------- */

function RepoCard({ repo, onClose }) {
  if (!repo) return null
  const color = languageColors[repo.language] || UNKNOWN_COLOR
  return (
    <div style={{
      position: "absolute", bottom: 24, left: "50%", transform: "translateX(-50%)",
      background: "rgba(2,8,23,0.92)", backdropFilter: "blur(16px)",
      border: `1px solid ${color}55`, borderRadius: 14,
      padding: "20px 28px", minWidth: 340, maxWidth: 480,
      fontFamily: "monospace", zIndex: 50,
      animation: "slideUp 0.3s ease"
    }}>
      <style>{`@keyframes slideUp { from { opacity:0; transform:translateX(-50%) translateY(20px)} to { opacity:1; transform:translateX(-50%) translateY(0)} }`}</style>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div>
          <div style={{ fontSize: 16, fontWeight: "bold", color, marginBottom: 4 }}>{repo.full_name}</div>
          <div style={{ fontSize: 12, color: "#94a3b8", marginBottom: 12, maxWidth: 360 }}>
            {repo.description || "No description"}
          </div>
        </div>
        <button onClick={onClose} style={{
          background: "none", border: "1px solid #334155", color: "#94a3b8",
          borderRadius: 6, padding: "3px 8px", cursor: "pointer", fontSize: 12, marginLeft: 16
        }}>✕</button>
      </div>
      <div style={{ display: "flex", gap: 16, fontSize: 12, color: "#64748b", marginBottom: 14 }}>
        <span>⭐ {repo.stargazers_count} stars</span>
        <span>🍴 {repo.forks_count} forks</span>
        <span>⚠️ {repo.open_issues_count} issues</span>
        {repo.language && <span style={{ color }}>● {repo.language}</span>}
      </div>
      <button
        onClick={() => window.open(repo.html_url, "_blank")}
        style={{
          background: color, color: "#000", border: "none",
          padding: "8px 20px", borderRadius: 8, cursor: "pointer",
          fontFamily: "monospace", fontWeight: "bold", fontSize: 12
        }}
      >
        Open on GitHub →
      </button>
    </div>
  )
}

/* ---------- App ---------- */

export default function App() {
  const [repos, setRepos] = useState([])
  const [username, setUsername] = useState("octocat")
  const [inputVal, setInputVal] = useState("octocat")
  const [flyMode, setFlyMode] = useState(false)
  const [loading, setLoading] = useState(false)
  const [selectedRepo, setSelectedRepo] = useState(null)
  const [activeLanguage, setActiveLanguage] = useState(null)
  const [introPlaying, setIntroPlaying] = useState(true)
  const [error, setError] = useState("")

  const galaxyPositions = useMemo(() => generateGalaxy(300), [])

  const filteredRepos = useMemo(() => {
    if (!activeLanguage) return repos.map(() => false)
    return repos.map(r => r.language !== activeLanguage)
  }, [repos, activeLanguage])

  const loadRepos = useCallback(async (user) => {
    setLoading(true); setError(""); setSelectedRepo(null)
    try {
      const res = await fetch(`https://api.github.com/users/${user}/repos?per_page=100&sort=stars`)
      if (!res.ok) throw new Error("User not found")
      const data = await res.json()
      setRepos(Array.isArray(data) ? data : [])
    } catch (e) {
      setError(e.message)
      setRepos([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { loadRepos(username) }, [username, loadRepos])

  useEffect(() => {
    const handler = (e) => {
      if (e.key === "f" || e.key === "F") setFlyMode(m => !m)
      if (e.key === "Escape") { setSelectedRepo(null); setActiveLanguage(null) }
    }
    window.addEventListener("keydown", handler)
    return () => window.removeEventListener("keydown", handler)
  }, [])

  const handleSubmit = () => {
    if (inputVal.trim()) { setUsername(inputVal.trim()); setIntroPlaying(true) }
  }

  return (
    <div style={{ width: "100vw", height: "100vh", background: "#000", position: "relative", overflow: "hidden" }}>

      {/* Top bar */}
      <div style={{
        position: "absolute", top: 16, left: 16, zIndex: 20,
        display: "flex", gap: 8, alignItems: "center"
      }}>
        <div style={{
          background: "rgba(2,8,23,0.9)", backdropFilter: "blur(12px)",
          border: "1px solid #1e293b", borderRadius: 10,
          display: "flex", overflow: "hidden"
        }}>
          <span style={{ padding: "0 12px", color: "#475569", display: "flex", alignItems: "center", fontSize: 14 }}>
            github.com/
          </span>
          <input
            value={inputVal}
            onChange={e => setInputVal(e.target.value)}
            onKeyDown={e => e.key === "Enter" && handleSubmit()}
            placeholder="username"
            style={{
              background: "transparent", border: "none", outline: "none",
              color: "#60a5fa", fontSize: 14, padding: "10px 0",
              fontFamily: "monospace", width: 160
            }}
          />
          <button onClick={handleSubmit} style={{
            background: "#1d4ed8", border: "none", color: "white",
            padding: "0 16px", cursor: "pointer", fontSize: 13
          }}>→</button>
        </div>

        <button onClick={() => setFlyMode(m => !m)} style={{
          background: flyMode ? "rgba(59,130,246,0.2)" : "rgba(2,8,23,0.85)",
          backdropFilter: "blur(12px)",
          border: `1px solid ${flyMode ? "#3b82f6" : "#1e293b"}`,
          color: flyMode ? "#60a5fa" : "#64748b",
          padding: "10px 14px", borderRadius: 10, cursor: "pointer",
          fontFamily: "monospace", fontSize: 12
        }}>
          {flyMode ? "🚀 Flying" : "🛸 Fly [F]"}
        </button>

        {loading && (
          <div style={{
            background: "rgba(2,8,23,0.85)", backdropFilter: "blur(12px)",
            border: "1px solid #1e293b", borderRadius: 10,
            padding: "10px 14px", fontSize: 12, color: "#60a5fa"
          }}>
            ◌ Loading…
          </div>
        )}
        {error && (
          <div style={{
            background: "rgba(127,29,29,0.5)", border: "1px solid #7f1d1d",
            borderRadius: 10, padding: "10px 14px", fontSize: 12, color: "#fca5a5"
          }}>
            ⚠ {error}
          </div>
        )}
      </div>

      {/* Repo count badge */}
      {repos.length > 0 && (
        <div style={{
          position: "absolute", top: 16, left: "50%", transform: "translateX(-50%)",
          zIndex: 20, background: "rgba(2,8,23,0.8)", backdropFilter: "blur(8px)",
          border: "1px solid #1e293b", borderRadius: 20, padding: "6px 16px",
          fontSize: 11, color: "#64748b", letterSpacing: 1, fontFamily: "monospace"
        }}>
        STARFORGE · {repos.length} REPOSITORIES · {username.toUpperCase()}        
        </div>
      )}

      {/* Help */}
      <div style={{
        position: "absolute", bottom: 16, left: 16, zIndex: 20,
        fontSize: 10, color: "#334155", fontFamily: "monospace", lineHeight: 1.8
      }}>
        DRAG to orbit · SCROLL to zoom · CLICK repo to inspect<br />
        [F] fly mode · [ESC] deselect · CLICK language to filter
      </div>

      {/* Stats sidebar */}
      {repos.length > 0 && (
        <StatsPanel repos={repos} activeLanguage={activeLanguage} setActiveLanguage={setActiveLanguage} />
      )}

      {/* Repo card */}
      <RepoCard repo={selectedRepo} onClose={() => setSelectedRepo(null)} />

      {/* 3D Canvas */}
      <Canvas
        camera={{ position: [0, 80, 0], fov: 60 }}
        style={{ position: "absolute", inset: 0 }}
        gl={{ antialias: true }}
      >
        <ambientLight intensity={0.3} />
        <pointLight position={[0, 0, 0]} intensity={2} color="#4488ff" />

        <Stars radius={120} depth={60} count={8000} factor={5} fade speed={0.5} />

        <EffectComposer>
          <Bloom intensity={1.4} luminanceThreshold={0.2} luminanceSmoothing={0.8} />
        </EffectComposer>

        <GalaxyGroup>
          <Constellations repos={repos} positions={galaxyPositions} activeLanguage={activeLanguage} />
          {repos.map((repo, i) => (
            <RepoStar
              key={repo.id}
              repo={repo}
              position={galaxyPositions[i % galaxyPositions.length]}
              selected={selectedRepo?.id === repo.id}
              onSelect={setSelectedRepo}
              filtered={filteredRepos[i]}
            />
          ))}
        </GalaxyGroup>

        {introPlaying
          ? <CinematicIntro done={false} onDone={() => setIntroPlaying(false)} />
          : flyMode
            ? <FlyCamera />
            : <OrbitControls enableDamping dampingFactor={0.06} />
        }
      </Canvas>
    </div>
  )
}