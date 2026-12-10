import { useState, useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getToken, getRole, logout, getUserId } from "../utils/auth";
import { useModal } from "../context/ModalContext";
import { useCart } from "../context/CartContext";
import { fetchUserProfileById, sendChatMessage, extractMemories } from "../services/api";
import logo from "../assets/logo.png";
import { Button } from "./ui/Button";

export default function Navbar() {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isAiChatOpen, setIsAiChatOpen] = useState(false);
  const [chatMessage, setChatMessage] = useState("");
  const [messages, setMessages] = useState([]);
  const [summary, setSummary] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [newChatLoading, setNewChatLoading] = useState(false);
  const [newChatError, setNewChatError] = useState("");
  const [user, setUser] = useState(null);
  const [imageError, setImageError] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [userId, setUserId] = useState(null);

  const navigate = useNavigate();
  const { showModal } = useModal();
  const { cartCount } = useCart();
  const profileRef = useRef(null);

  const handleNewChat = async () => {
    // Prevent double-clicks
    if (newChatLoading) return;

    // If conversation is empty, just reset state — no backend call needed
    const hasContent =
      messages.length > 0 || (summary && summary.trim().length > 0);
    if (!hasContent) {
      setMessages([]);
      setSummary("");
      setChatMessage("");
      setNewChatError("");
      return;
    }

    setNewChatLoading(true);
    setNewChatError("");

    // Snapshot current conversation before clearing
    const currentMessages = messages;
    const currentSummary = summary;

    try {
      await extractMemories(currentMessages, currentSummary);
      // Memory saved successfully — clear conversation
      setMessages([]);
      setSummary("");
      setChatMessage("");
    } catch (err) {
      const status = err?.response?.status;

      if (status === 401 || status === 403) {
        // Auth failure — user likely logged out in another tab; clear anyway
        setMessages([]);
        setSummary("");
        setChatMessage("");
        return;
      }

      // For any other error (timeout, 502, etc.) keep the conversation
      // so the user can retry, but don't be alarmist about it.
      setNewChatError(
        "Could not save memories right now. Try again or close to discard."
      );
    } finally {
      setNewChatLoading(false);
    }
  };
  const handleSendMessage = async () => {
    if (!chatMessage.trim() || chatLoading) return;

    const userMessage = chatMessage.trim();

    setMessages((prev) => [...prev, { role: "user", text: userMessage }]);

    setChatMessage("");
    setChatLoading(true);

    try {
      const history = messages.map(({ role, text }) => ({
        role,
        text,
      }));

      const response = await sendChatMessage(userMessage, history, summary);

      setSummary(response.summary);

      setMessages((prev) => {
        const updatedMessages = history.length >= 8 ? prev.slice(-5) : prev;

        return [
          ...updatedMessages,
          { role: "assistant", text: response.response },
        ];
      });
    } catch (err) {
      console.error("Chat request failed:", err);

      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: "Sorry, something went wrong. Please try again.",
        },
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  /* ========================
     CHECK AUTH STATE
  ======================== */
  useEffect(() => {
    const checkAuth = () => {
      const token = getToken();
      const role = getRole();
      const id = getUserId();

      setIsAuthenticated(!!token);
      setIsAdmin(role === "ADMIN");
      setUserId(id);
    };

    checkAuth();
    window.addEventListener("storage", checkAuth);
    window.addEventListener("authChange", checkAuth);

    return () => {
      window.removeEventListener("storage", checkAuth);
      window.removeEventListener("authChange", checkAuth);
    };
  }, []);

  /* ========================
     FETCH USER PROFILE (FOR NAME + IMAGE)
  ======================== */
  useEffect(() => {
    const loadUser = async () => {
      if (!isAuthenticated || !userId) return;

      try {
        const data = await fetchUserProfileById(userId);
        setUser(data);
        setImageError(false);
      } catch {
        setUser(null);
      }
    };

    loadUser();
  }, [isAuthenticated, isAdmin, userId]);

  /* ========================
     CLOSE DROPDOWN ON OUTSIDE CLICK
  ======================== */
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (profileRef.current && !profileRef.current.contains(event.target)) {
        setIsProfileOpen(false);
      }
    };

    if (isProfileOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isProfileOpen]);

  /* ========================
     LOGOUT
  ======================== */
  const handleLogout = () => {
    showModal({
      title: "Logout",
      message: "Are you sure you want to log out?",
      type: "confirm",
      onConfirm: () => {
        logout();

        setUser(null);
        setImageError(false);

        window.dispatchEvent(new Event("authChange"));

        setIsMenuOpen(false);
        setIsProfileOpen(false);
        navigate("/login");
      },
    });
  };
  // Helper component for Nav Links
  const NavLink = ({ to, children }) => (
    <Link
      to={to}
      className="relative text-slate-300 font-medium hover:text-white transition-colors duration-300 group py-2"
    >
      {children}
      <span className="absolute bottom-0 left-0 w-0 h-0.5 bg-primary rounded-full transition-all duration-300 group-hover:w-full"></span>
    </Link>
  );

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 bg-[#0F172A]/80 backdrop-blur-xl border-b border-white/10 shadow-lg transition-all duration-300">
      {/* Centered Content Container */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16 md:h-20">
          {/* LOGO */}
          <div className="flex items-center gap-3">
            <Link to="/" className="flex items-center space-x-2 group">
              <div className="transition-transform duration-300 group-hover:scale-110">
                <img
                  src={logo}
                  alt="ExoCommerce"
                  className="h-10 w-auto md:h-12 drop-shadow-sm"
                />
              </div>
            </Link>

            {/* Admin Badge - Only visible to admins */}
            {isAdmin && (
              <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-orange-500/20 to-red-500/20 border border-orange-500/30 rounded-full backdrop-blur-sm animate-fade-in">
                <svg
                  className="w-4 h-4 text-orange-400"
                  fill="currentColor"
                  viewBox="0 0 20 20"
                >
                  <path
                    fillRule="evenodd"
                    d="M2.166 4.999A11.954 11.954 0 0010 1.944 11.954 11.954 0 0017.834 5c.11.65.166 1.32.166 2.001 0 5.225-3.34 9.67-8 11.317C5.34 16.67 2 12.225 2 7c0-.682.057-1.35.166-2.001zm11.541 3.708a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
                    clipRule="evenodd"
                  />
                </svg>
                <span className="text-xs font-bold text-orange-300 tracking-wide">
                  ADMIN
                </span>
              </div>
            )}
          </div>

          {/* DESKTOP LINKS */}
          <div className="hidden md:flex items-center space-x-8">
            <NavLink to="/">Home</NavLink>

            {isAuthenticated && !isAdmin && (
              <NavLink to="/orders/my">My Orders</NavLink>
            )}

            {isAdmin && (
              <>
                <NavLink to="/admin">Dashboard</NavLink>
                <NavLink to="/admin/products">Manage Products</NavLink>
                <NavLink to="/admin/categories">Manage Categories</NavLink>
              </>
            )}
          </div>

          {/* RIGHT SECTION */}
          <div className="flex items-center space-x-3 md:space-x-5">
            {/* AI ASSISTANT */}
            {isAuthenticated && (
              <button
                onClick={() => setIsAiChatOpen(true)}
                title="ExoCommerce AI Assistant"
                className="relative p-3 rounded-xl
                text-orange-400
                bg-orange-500/10
                border border-orange-500/20
                shadow-lg shadow-orange-500/5
                hover:bg-orange-500/20
                hover:border-orange-400/50
                hover:shadow-orange-500/20
                hover:scale-110
                transition-all duration-300"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="w-5 h-5"
                >
                  <path d="M12 3V2" />
                  <path d="M9 5.5a3 3 0 0 1 6 0" />
                  <rect x="3" y="7" width="18" height="14" rx="4" />
                  <path d="M8 13h.01M16 13h.01" />
                  <path d="M9 17h6" />
                  <path d="m20 3 1 1 1-1-1-1-1 1Z" />
                </svg>

                <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-orange-400 rounded-full ring-2 ring-[#0F172A]" />
              </button>
            )}
            {/* CART - Only for Customers */}
            {isAuthenticated && !isAdmin && (
              <Link
                to="/cart"
                className="relative p-2 rounded-full text-slate-300 hover:text-white hover:bg-white/10 transition-all duration-300 group"
              >
                {/* SVG Cart Icon */}
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="w-6 h-6 transform group-hover:-translate-y-0.5 transition-transform"
                >
                  <circle cx="9" cy="21" r="1"></circle>
                  <circle cx="20" cy="21" r="1"></circle>
                  <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path>
                </svg>

                {cartCount > 0 && (
                  <span className="absolute top-0 right-0 bg-primary text-white text-[10px] font-bold rounded-full h-5 w-5 flex items-center justify-center shadow-sm ring-2 ring-[#0F172A] transform scale-100 animate-fade-in">
                    {cartCount}
                  </span>
                )}
              </Link>
            )}

            {/* AUTH Buttons / Profile */}
            <div className="hidden md:flex items-center space-x-3">
              {!isAuthenticated ? (
                <>
                  <Link to="/login">
                    <Button
                      variant="ghost"
                      className="rounded-full font-semibold hover:bg-white/10 text-slate-300 hover:text-white"
                    >
                      Sign In
                    </Button>
                  </Link>
                  <Link to="/register">
                    <Button
                      variant="primary"
                      className="rounded-full px-6 shadow-lg shadow-orange-500/20 hover:shadow-orange-500/40 hover:-translate-y-0.5 transition-all duration-300 font-bold border-none"
                    >
                      Sign Up
                    </Button>
                  </Link>
                </>
              ) : (
                <div className="relative" ref={profileRef}>
                  <button
                    onClick={() => setIsProfileOpen(!isProfileOpen)}
                    className="flex items-center space-x-2 p-1 rounded-full hover:bg-white/10 transition-colors border-2 border-transparent hover:border-white/10"
                  >
                    <div className="w-10 h-10 rounded-full overflow-hidden bg-gradient-to-br from-slate-700 to-slate-800 text-white flex items-center justify-center font-bold shadow-md ring-2 ring-[#0F172A]">
                      {user?.hasProfileImage && !imageError ? (
                        <img
                          src={`${import.meta.env.VITE_API_BASE_URL}${user.profileImageUrl}?uid=${user.id}&t=${user.updatedAt}`}
                          onError={() => setImageError(true)}
                          alt={user?.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-lg">
                          {user?.name?.charAt(0)?.toUpperCase() || "U"}
                        </span>
                      )}
                    </div>
                  </button>

                  {isProfileOpen && (
                    <div className="absolute right-0 mt-4 w-56 bg-[#0F172A]/95 backdrop-blur-xl rounded-2xl shadow-2xl border border-white/10 py-2 overflow-hidden animate-fade-in origin-top-right text-slate-200">
                      <div className="px-4 py-3 border-b border-white/10 bg-white/5">
                        <p className="text-sm text-slate-400">Signed in as</p>
                        <p className="font-bold text-white truncate">
                          {user?.email || "User"}
                        </p>
                      </div>

                      <Link
                        to="/profile"
                        onClick={() => setIsProfileOpen(false)}
                        className="block px-4 py-3 text-sm text-slate-300 hover:bg-white/10 hover:text-white transition-colors flex items-center gap-2"
                      >
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          className="h-4 w-4"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                          />
                        </svg>
                        My Profile
                      </Link>

                      <button
                        onClick={handleLogout}
                        className="w-full text-left px-4 py-3 text-sm text-red-400 hover:bg-red-500/10 transition-colors flex items-center gap-2"
                      >
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          className="h-4 w-4"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
                          />
                        </svg>
                        Logout
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* MOBILE TOGGLE - Styled */}
            <button
              onClick={() => setIsMenuOpen(!isMenuOpen)}
              className="md:hidden p-2 text-slate-300 hover:text-white transition-colors"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={2}
                stroke="currentColor"
                className="w-7 h-7"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5"
                />
              </svg>
            </button>
          </div>
        </div>

        {/* MOBILE MENU (Simple Expand) */}
        {isMenuOpen && (
          <div className="md:hidden py-4 border-t border-white/10 animate-fade-in bg-[#0F172A]/95 rounded-b-2xl">
            <div className="flex flex-col space-y-2">
              <Link
                to="/"
                className="px-4 py-2 hover:bg-white/5 text-slate-300 font-medium rounded-lg"
                onClick={() => setIsMenuOpen(false)}
              >
                Home
              </Link>
              {isAuthenticated && !isAdmin && (
                <Link
                  to="/orders/my"
                  className="px-4 py-2 hover:bg-white/5 text-slate-300 font-medium rounded-lg"
                  onClick={() => setIsMenuOpen(false)}
                >
                  My Orders
                </Link>
              )}
              {isAdmin && (
                <>
                  <Link
                    to="/admin"
                    className="px-4 py-2 hover:bg-white/5 text-slate-300 font-medium rounded-lg"
                    onClick={() => setIsMenuOpen(false)}
                  >
                    Dashboard
                  </Link>
                  <Link
                    to="/admin/products"
                    className="px-4 py-2 hover:bg-white/5 text-slate-300 font-medium rounded-lg"
                    onClick={() => setIsMenuOpen(false)}
                  >
                    Manage Products
                  </Link>
                  <Link
                    to="/admin/categories"
                    className="px-4 py-2 hover:bg-white/5 text-slate-300 font-medium rounded-lg"
                    onClick={() => setIsMenuOpen(false)}
                  >
                    Manage Categories
                  </Link>
                </>
              )}

              {!isAuthenticated && (
                <div className="flex flex-col gap-2 px-4 pt-2">
                  <Link
                    to="/login"
                    onClick={() => setIsMenuOpen(false)}
                    className="w-full text-center py-2 rounded-full border border-white/20 text-slate-300 font-bold hover:bg-white/10"
                  >
                    Sign In
                  </Link>
                  <Link
                    to="/register"
                    onClick={() => setIsMenuOpen(false)}
                    className="w-full text-center py-2 rounded-full bg-primary text-white font-bold shadow-md hover:bg-primary-hover"
                  >
                    Sign Up
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
      {/* AI CHAT PANEL */}
      {isAiChatOpen && (
        <div className="fixed inset-0 z-[100] flex justify-end">
          {/* BACKDROP */}
          <div
            className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            onClick={() => setIsAiChatOpen(false)}
          />

          {/* CHAT PANEL */}
          <div className="relative z-10 w-full sm:w-[400px] h-full sm:h-[80vh] sm:my-auto sm:mr-6 bg-[#0F172A] border border-white/10 sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden">
            {/* HEADER */}
            <div className="flex items-center justify-between p-4 border-b border-white/10 bg-[#172033]">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-orange-500/15 border border-orange-500/20 flex items-center justify-center text-orange-400">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    className="w-6 h-6"
                  >
                    <rect x="3" y="7" width="18" height="14" rx="4" />
                    <path d="M12 3v4M8 13h.01M16 13h.01M9 17h6" />
                  </svg>
                </div>

                <div>
                  <h3 className="text-white font-bold">Exo AI Assistant</h3>
                  <p className="text-xs text-green-400">● Online</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {/* NEW CHAT */}
                <button
                  onClick={handleNewChat}
                  disabled={newChatLoading}
                  title={newChatLoading ? "Saving memories…" : "New Chat"}
                  className="w-9 h-9 flex items-center justify-center rounded-lg
    text-slate-300 hover:text-white
    hover:bg-white/10 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {newChatLoading ? (
                    <svg className="w-5 h-5 animate-spin" viewBox="0 0 24 24" fill="none">
                      <circle className="opacity-25" cx="12" cy="12" r="10"
                        stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor"
                        d="M4 12a8 8 0 018-8v8H4z" />
                    </svg>
                  ) : (
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="w-5 h-5"
                    >
                      <path d="M12 5v14M5 12h14" />
                    </svg>
                  )}
                </button>

                {/* CLOSE CHAT */}
                <button
                  onClick={() => setIsAiChatOpen(false)}
                  className="text-slate-400 hover:text-white text-2xl"
                >
                  ×
                </button>
              </div>
            </div>

            {/* ERROR BANNER */}
            {newChatError && (
              <div className="px-4 py-2 bg-red-500/10 border-b border-red-500/20 text-red-400 text-xs flex items-center justify-between">
                <span>{newChatError}</span>
                <button
                  onClick={() => setNewChatError("")}
                  className="ml-2 text-red-400 hover:text-red-300 font-bold"
                >
                  ×
                </button>
              </div>
            )}

            {/* MESSAGES */}
            <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
              {messages.length === 0 && (
                <div className="flex justify-start">
                  <div className="max-w-[85%] bg-slate-800 text-slate-200 p-3 rounded-2xl rounded-bl-sm text-sm">
                    Hello! I'm your ExoCommerce AI assistant. How can I help you
                    today?
                  </div>
                </div>
              )}

              {messages.map((msg, index) => (
                <div
                  key={index}
                  className={`flex ${
                    msg.role === "user" ? "justify-end" : "justify-start"
                  }`}
                >
                  <div
                    className={`max-w-[85%] p-3 rounded-2xl text-sm whitespace-pre-wrap ${
                      msg.role === "user"
                        ? "bg-orange-600 text-white rounded-br-sm"
                        : "bg-slate-800 text-slate-200 rounded-bl-sm"
                    }`}
                  >
                    {msg.text}
                  </div>
                </div>
              ))}

              {chatLoading && (
                <p className="text-sm text-slate-400">Exo AI is typing...</p>
              )}
            </div>

            {/* INPUT */}
            <div className="p-4 border-t border-white/10 flex gap-2">
              <input
                type="text"
                value={chatMessage}
                onChange={(e) => setChatMessage(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleSendMessage();
                }}
                placeholder="Ask anything..."
                className="flex-1 min-w-0 bg-slate-800 text-white placeholder-slate-400 border border-white/10 rounded-xl px-4 py-3 outline-none focus:border-orange-500"
              />

              <button
                onClick={handleSendMessage}
                disabled={chatLoading || !chatMessage.trim()}
                className="bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white px-4 rounded-xl transition-colors"
              >
                Send
              </button>
            </div>
          </div>
        </div>
      )}
    </nav>
  );
}
