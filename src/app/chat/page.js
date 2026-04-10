"use client";

import React, { useState, useEffect, useRef } from "react";
import io from "socket.io-client";
import { 
  Send, User, Users, Hash, MessageSquare, Settings, Plus, Search,
  MoreVertical, Paperclip, Smile, Bell, CheckCheck, X, ShieldCheck, LogOut,
  Menu, ArrowLeft
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import EmojiPicker from "emoji-picker-react";

const SOCKET_URL = process.env.NEXT_PUBLIC_SOCKET_URL || "http://localhost:3001";

export default function ChatPage() {
  const [userId, setUserId] = useState("");
  const [isRegistered, setIsRegistered] = useState(false);
  const [currentTab, setCurrentTab] = useState("rooms");
  const [activeChat, setActiveChat] = useState({ id: "General", type: "room" });
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [userList, setUserList] = useState([]);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newRoomName, setNewRoomName] = useState("");
  const [showSidebar, setShowSidebar] = useState(true);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [typingUsers, setTypingUsers] = useState({}); // { targetId: [users...] }
  
  const socketRef = useRef(null);
  const messagesEndRef = useRef(null);
  const typingTimeoutRef = useRef(null);

  const scrollToBottom = () => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, activeChat]);

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 768) setShowSidebar(true);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    const savedId = localStorage.getItem("nexus_userId");
    if (savedId) setUserId(savedId);

    const socket = io(SOCKET_URL, {
      reconnection: true,
      reconnectionAttempts: 10
    });
    socketRef.current = socket;

    socket.on("connect", () => {
      const currentSavedId = localStorage.getItem("nexus_userId");
      if (currentSavedId) {
        socket.emit("register", currentSavedId);
        setIsRegistered(true);
        socket.emit("join_room", "General");
      }
    });
    
    socket.on("message_history", (history) => setMessages(history));
    socket.on("receive_message", (data) => setMessages((prev) => [...prev, { ...data, type: "room" }]));
    socket.on("receive_private_message", (data) => setMessages((prev) => [...prev, { ...data, type: "private" }]));
    socket.on("room_list", (list) => setRooms(list));
    socket.on("room_created", (newRoom) => setRooms((prev) => Array.from(new Set([...prev, newRoom]))));
    socket.on("user_list", (list) => setUserList(list));
    
    // Typing Listeners
    socket.on("user_typing", (data) => {
      setTypingUsers((prev) => {
        const key = data.targetId;
        const current = prev[key] || [];
        if (!current.includes(data.sender)) {
          return { ...prev, [key]: [...current, data.sender] };
        }
        return prev;
      });
    });

    socket.on("user_stop_typing", (data) => {
      setTypingUsers((prev) => {
        const key = data.targetId;
        const current = prev[key] || [];
        return { ...prev, [key]: current.filter(u => u !== data.sender) };
      });
    });

    return () => socket.disconnect();
  }, []);

  const handleRegister = (e) => {
    e.preventDefault();
    const cleanId = userId.trim();
    if (cleanId && socketRef.current) {
      localStorage.setItem("nexus_userId", cleanId);
      socketRef.current.emit("register", cleanId);
      setIsRegistered(true);
      socketRef.current.emit("join_room", "General");
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("nexus_userId");
    window.location.reload();
  };

  const handleSelectChat = (id, type) => {
    setActiveChat({ id, type });
    if (type === "room") socketRef.current?.emit("join_room", id);
    if (window.innerWidth < 768) setShowSidebar(false);
    setShowEmojiPicker(false);
  };

  const handleInputChange = (e) => {
    setMessage(e.target.value);
    
    if (socketRef.current) {
      socketRef.current.emit("typing", {
        targetId: activeChat.id,
        isRoom: activeChat.type === "room",
        sender: userId
      });

      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      
      typingTimeoutRef.current = setTimeout(() => {
        socketRef.current.emit("stop_typing", {
          targetId: activeChat.id,
          isRoom: activeChat.type === "room",
          sender: userId
        });
      }, 2000);
    }
  };

  const onEmojiClick = (emojiObject) => {
    setMessage((prev) => prev + emojiObject.emoji);
  };

  const sendMessage = (e) => {
    e.preventDefault();
    if (!message.trim() || !socketRef.current) return;

    if (activeChat.type === "room") {
      socketRef.current.emit("send_room_message", { room: activeChat.id, message, sender: userId });
    } else {
      socketRef.current.emit("send_private_message", { recipientId: activeChat.id, message, sender: userId });
      setMessages((prev) => [...prev, { sender: userId, recipientId: activeChat.id, message, type: "private", timestamp: new Date().toISOString() }]);
    }
    
    socketRef.current.emit("stop_typing", {
      targetId: activeChat.id,
      isRoom: activeChat.type === "room",
      sender: userId
    });
    
    setMessage("");
    setShowEmojiPicker(false);
  };

  const filteredMessages = messages.filter(m => {
    if (activeChat.type === "room") return m.room === activeChat.id;
    return (m.sender === userId && m.recipientId === activeChat.id) || 
           (m.sender === activeChat.id && m.recipientId === userId) ||
           (m.recipient === activeChat.id && m.sender === userId);
  });

  const currentTypingUsers = typingUsers[activeChat.id] || [];

  if (!isRegistered) {
    return (
      <div className="min-h-screen bg-neutral-950 flex items-center justify-center p-4">
        <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="bg-neutral-900 md:p-10 p-6 rounded-3xl border border-neutral-800 w-full max-w-md shadow-2xl relative overflow-hidden">
          <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-emerald-500 to-blue-500"></div>
          <div className="flex justify-center mb-8"><div className="md:w-20 md:h-20 w-16 h-16 bg-emerald-500/10 rounded-2xl flex items-center justify-center border border-emerald-500/20"><MessageSquare className="text-emerald-500 md:w-10 md:h-10 w-8 h-8" /></div></div>
          <h2 className="text-2xl md:text-3xl font-black text-white text-center mb-10 tracking-tight uppercase tracking-widest">Connect Identity</h2>
          <form onSubmit={handleRegister} className="space-y-6">
            <input autoFocus value={userId} onChange={(e) => setUserId(e.target.value)} placeholder="Type unique name..." className="w-full bg-black border border-neutral-800 text-white px-6 py-4 rounded-xl focus:outline-none focus:border-emerald-500 transition-all font-bold placeholder:text-neutral-800" required />
            <button type="submit" className="w-full bg-white text-black font-black py-4 rounded-xl shadow-xl hover:bg-emerald-500 hover:text-white flex items-center justify-center gap-3 uppercase text-xs tracking-widest font-bold transition-all">Launch Chat</button>
          </form>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-neutral-950 text-neutral-200 overflow-hidden font-sans">
      {/* Sidebar */}
      <div className={`${showSidebar ? "flex" : "hidden md:flex"} w-full md:w-80 border-r border-neutral-900 flex-col bg-neutral-950 z-30 transition-all`}>
        <div className="p-6 border-b border-neutral-900 flex items-center justify-between bg-neutral-950/50 backdrop-blur-md">
          <div className="flex items-center gap-4">
            <div className="relative"><div className="w-10 h-10 rounded-xl bg-neutral-800 border border-neutral-800 flex items-center justify-center overflow-hidden"><img src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${userId}`} alt="Me" className="w-full h-full object-cover" /></div><div className="absolute -bottom-1 -right-1 w-3.5 h-3.5 bg-emerald-500 border-2 border-neutral-950 rounded-full"></div></div>
            <p className="font-extrabold text-white text-sm truncate max-w-[100px]">{userId}</p>
          </div>
          <div className="flex gap-2">
            <Plus onClick={() => setShowCreateModal(true)} className="w-5 h-5 text-neutral-600 cursor-pointer hover:text-emerald-500 transition-colors" />
            <LogOut onClick={handleLogout} className="w-5 h-5 text-neutral-600 cursor-pointer hover:text-red-500 transition-colors" />
          </div>
        </div>

        <div className="px-4 py-4 flex gap-2">
          <button onClick={() => setCurrentTab("rooms")} className={`flex-1 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest flex items-center justify-center gap-2 transition-all border ${currentTab === "rooms" ? "bg-white text-black border-transparent" : "bg-neutral-900 text-neutral-600 border-neutral-800"}`}>Rooms</button>
          <button onClick={() => setCurrentTab("private")} className={`flex-1 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest flex items-center justify-center gap-2 transition-all border ${currentTab === "private" ? "bg-white text-black border-transparent" : "bg-neutral-900 text-neutral-600 border-neutral-800"}`}>Direct</button>
        </div>

        <div className="flex-1 overflow-y-auto px-2 space-y-1 custom-scrollbar">
          {currentTab === "rooms" ? (
            rooms.map((room) => (
              <button key={room} onClick={() => handleSelectChat(room, "room")} className={`w-full flex items-center gap-4 p-4 rounded-xl transition-all ${activeChat.id === room && activeChat.type === "room" ? "bg-emerald-600 text-white" : "hover:bg-neutral-900 text-neutral-500"}`}>
                <Hash className="w-5 h-5 shrink-0" /><p className="font-bold text-sm truncate">{room}</p>
              </button>
            ))
          ) : (
            userList.filter(u => u !== userId).map((user) => (
              <button key={user} onClick={() => handleSelectChat(user, "private")} className={`w-full flex items-center gap-4 p-4 rounded-xl transition-all ${activeChat.id === user && activeChat.type === "private" ? "bg-blue-600 text-white" : "hover:bg-neutral-900 text-neutral-500"}`}>
                <div className="w-10 h-10 shrink-0 rounded-full overflow-hidden bg-neutral-800 border border-neutral-700 flex items-center justify-center"><img src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${user}`} alt="U" className="w-full h-full object-cover" /></div>
                <p className="font-bold text-sm truncate">{user}</p>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Main Chat Area */}
      <div className={`${!showSidebar ? "flex" : "hidden md:flex"} flex-1 flex-col bg-black relative transition-all`}>
        {/* Chat Header */}
        <div className="h-20 border-b border-neutral-900 flex items-center justify-between px-6 md:px-10 bg-neutral-950/90 backdrop-blur-xl z-20">
          <div className="flex items-center gap-4 md:gap-5">
            <button onClick={() => setShowSidebar(true)} className="md:hidden p-2 -ml-2 text-neutral-400 hover:text-white"><ArrowLeft className="w-6 h-6" /></button>
            <div className={`w-10 h-10 md:w-12 md:h-12 rounded-xl flex items-center justify-center ${activeChat.type === 'room' ? 'bg-emerald-500/10 text-emerald-500' : 'bg-blue-500/10 text-blue-500'}`}>{activeChat.type === 'room' ? <Hash className="w-5 h-5 md:w-6 md:h-6" /> : <User className="w-5 h-5 md:w-6 md:h-6" />}</div>
            <div className="min-w-0">
              <h3 className="font-black text-white text-base md:text-xl tracking-tight truncate">{activeChat.id}</h3>
              <div className="h-4">
                {currentTypingUsers.length > 0 && (
                  <p className="text-[10px] text-emerald-500 font-bold animate-pulse">
                    {currentTypingUsers.join(", ")} {currentTypingUsers.length > 1 ? "are" : "is"} typing...
                  </p>
                )}
              </div>
            </div>
          </div>
          <MoreVertical className="w-5 h-5 text-neutral-600 cursor-pointer" />
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 md:p-10 space-y-6 custom-scrollbar flex flex-col pt-24">
          <div className="flex-1" />
          <AnimatePresence initial={false}>
            {filteredMessages.map((msg, idx) => {
              const isMe = msg.sender === userId;
              return (
                <motion.div key={idx} initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className={`flex ${isMe ? "justify-end" : "justify-start"}`}>
                  <div className={`p-4 rounded-2xl max-w-[85%] md:max-w-[70%] ${isMe ? "bg-emerald-600 text-white rounded-tr-none" : "bg-neutral-900 text-neutral-300 rounded-tl-none border border-neutral-800"}`}>
                    {!isMe && <p className="text-[10px] font-black text-emerald-500 uppercase mb-1">{msg.sender}</p>}
                    <p className="text-sm leading-relaxed">{msg.message}</p>
                    <p className="text-[8px] mt-1.5 opacity-40 text-right font-bold">{new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
          <div ref={messagesEndRef} />
        </div>

        {/* Input Area */}
        <div className="p-4 md:p-6 bg-neutral-950/80 backdrop-blur-md border-t border-neutral-900 relative">
          <AnimatePresence>
            {showEmojiPicker && (
              <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 20 }} className="absolute bottom-28 left-4 md:left-10 z-50">
                <EmojiPicker onEmojiClick={onEmojiClick} theme="dark" width={300} height={400} />
              </motion.div>
            )}
          </AnimatePresence>
          <form onSubmit={sendMessage} className="flex items-center gap-3 md:gap-4 max-w-5xl mx-auto">
            <div className="flex-1 bg-neutral-900 border border-neutral-800 rounded-2xl flex items-center px-4 md:px-6 focus-within:border-neutral-700 transition-all">
              <Smile onClick={() => setShowEmojiPicker(!showEmojiPicker)} className={`w-6 h-6 shrink-0 cursor-pointer transition-colors ${showEmojiPicker ? 'text-emerald-500' : 'text-neutral-600 hover:text-white'}`} />
              <input 
                 placeholder="Message..." 
                 value={message} 
                 onChange={handleInputChange} 
                 className="flex-1 bg-transparent text-white px-3 py-4 text-sm focus:outline-none placeholder:text-neutral-700" 
              />
              <Paperclip className="w-5 h-5 text-neutral-600 shrink-0 cursor-pointer hidden sm:block" />
            </div>
            <button type="submit" className="w-14 h-14 bg-emerald-500 text-white rounded-2xl flex items-center justify-center hover:bg-emerald-400 transition-all shadow-xl shadow-emerald-500/10"><Send className="w-6 h-6" /></button>
          </form>
        </div>
      </div>

      {/* Modal Re-use */}
      <AnimatePresence>
        {showCreateModal && (
          <div className="fixed inset-0 z-100 flex items-center justify-center p-4 bg-black/95 backdrop-blur-sm">
            <div className="bg-neutral-900 border border-neutral-800 p-8 rounded-3xl w-full max-w-sm relative shadow-2xl">
              <X onClick={() => setShowCreateModal(false)} className="absolute top-6 right-6 text-neutral-600 cursor-pointer" />
              <h3 className="text-xl font-black text-white mb-8 text-center uppercase tracking-widest">New Session</h3>
              <form onSubmit={(e) => { e.preventDefault(); if(newRoomName.trim()){ socketRef.current.emit("create_room", newRoomName.trim()); handleSelectChat(newRoomName.trim(), "room"); setNewRoomName(""); setShowCreateModal(false); } }} className="space-y-6">
                <input autoFocus value={newRoomName} onChange={(e) => setNewRoomName(e.target.value)} placeholder="Room Name..." className="w-full bg-black border border-neutral-800 text-white px-5 py-4 rounded-xl focus:outline-none focus:border-emerald-500 transition-all text-sm font-bold" />
                <button type="submit" className="w-full bg-white text-black font-black py-4 rounded-xl hover:bg-emerald-500 hover:text-white transition-all uppercase text-xs tracking-widest">Create</button>
              </form>
            </div>
          </div>
        )}
      </AnimatePresence>

      <style jsx global>{`
        .custom-scrollbar::-webkit-scrollbar { width: 3px; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: #1a1a1a; border-radius: 10px; }
        .EmojiPickerReact { --epr-bg-color: #0a0a0a !important; --epr-category-label-bg-color: #0a0a0a !important; border: 1px solid #262626 !important; }
      `}</style>
    </div>
  );
}
