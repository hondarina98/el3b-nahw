/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { UserProfile } from '../game/types';
import { soundManager } from '../utils/sound';

interface SupportChatModalProps {
  isOpen: boolean;
  onClose: () => void;
  userProfile: UserProfile;
  onOpenShop?: () => void;
  onOpenAuth?: () => void;
  onOpenTeacherDashboard?: () => void;
}

interface ChatMessage {
  id: string;
  sender: 'user' | 'bot';
  text: string;
  suggestedAction?: string;
  timestamp: number;
}

interface SupportTicket {
  id: string;
  subject: string;
  category: string;
  description: string;
  status: 'open' | 'in_progress' | 'resolved';
  priority: string;
  createdAt: number;
  aiSuggestedSolution?: string;
}

export const SupportChatModal: React.FC<SupportChatModalProps> = ({
  isOpen,
  onClose,
  userProfile,
  onOpenShop,
  onOpenAuth,
  onOpenTeacherDashboard,
}) => {
  const [activeTab, setActiveTab] = useState<'bot_chat' | 'new_ticket' | 'my_tickets'>('bot_chat');
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome_1',
      sender: 'bot',
      text: 'مرحباً بك! أنا "مساعد نحو الذكي" للدعم الفني 🤖\nكيف يمكنني مساعدتك اليوم؟ يمكنك سؤالي عن استعادة الحساب، عمليات الدفع الإلكتروني وتفعيل باقة الموسم، قواعد كروت الملك والوزير، نظام الطاقة، أو فتح تذكرة دعم رسمي.',
      timestamp: Date.now(),
    },
  ]);
  const [inputMessage, setInputMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // New ticket state
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketCategory, setTicketCategory] = useState<'account' | 'payment' | 'gameplay' | 'teacher' | 'other'>('payment');
  const [ticketDescription, setTicketDescription] = useState('');
  const [myTickets, setMyTickets] = useState<SupportTicket[]>([]);
  const [ticketSuccessNotice, setTicketSuccessNotice] = useState<string | null>(null);

  // Auto-scroll chat to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Load tickets on mount or tab switch
  useEffect(() => {
    if (activeTab === 'my_tickets') {
      fetch('/api/support/tickets')
        .then((r) => r.json())
        .then((d) => {
          if (d.tickets) setMyTickets(d.tickets);
        })
        .catch(() => {});
    }
  }, [activeTab]);

  if (!isOpen) return null;

  const handleSendMessage = async (customText?: string) => {
    const textToSend = customText || inputMessage;
    if (!textToSend.trim() || loading) return;

    soundManager.playCardSelect();
    const userMsg: ChatMessage = {
      id: `usr_${Date.now()}`,
      sender: 'user',
      text: textToSend.trim(),
      timestamp: Date.now(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputMessage('');
    setLoading(true);

    try {
      const res = await fetch('/api/support/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: textToSend,
          userId: userProfile.id,
          userName: userProfile.name || userProfile.username,
        }),
      });

      const data = await res.json();
      setLoading(false);

      if (data.reply) {
        soundManager.playMatchSuccess();
        setMessages((prev) => [
          ...prev,
          {
            id: `bot_${Date.now()}`,
            sender: 'bot',
            text: data.reply,
            suggestedAction: data.suggestedAction,
            timestamp: Date.now(),
          },
        ]);
      }
    } catch {
      setLoading(false);
      setMessages((prev) => [
        ...prev,
        {
          id: `bot_err_${Date.now()}`,
          sender: 'bot',
          text: 'عذراً، حدث خطأ مؤقت في الاتصال بالبوت الذكي. يمكنك فتح تذكرة دعم فني وسنقوم بمتابعتها فوراً.',
          timestamp: Date.now(),
        },
      ]);
    }
  };

  const handleCreateTicketSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketSubject.trim() || !ticketDescription.trim()) return;

    setLoading(true);
    soundManager.playCardSelect();

    try {
      const res = await fetch('/api/support/ticket', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: userProfile.id,
          userName: userProfile.name || userProfile.username,
          userEmail: userProfile.email || `${userProfile.username}@el3ab-nahw.com`,
          category: ticketCategory,
          subject: ticketSubject.trim(),
          description: ticketDescription.trim(),
        }),
      });

      const data = await res.json();
      setLoading(false);

      if (data.success && data.ticket) {
        soundManager.playVictoryFanfare();
        setMyTickets((prev) => [data.ticket, ...prev]);
        setTicketSuccessNotice(`تم إنشاء التذكرة بنجاح برقم: ${data.ticket.id}. قام البوت الذكي بجدولة الرد ومطابقة المعاملة.`);
        setTicketSubject('');
        setTicketDescription('');
        setTimeout(() => {
          setActiveTab('my_tickets');
          setTicketSuccessNotice(null);
        }, 2200);
      }
    } catch {
      setLoading(false);
      soundManager.playMatchError();
    }
  };

  const handleExecuteSuggestedAction = (action?: string) => {
    if (!action) return;
    onClose();
    if (action === 'open_auth_modal' && onOpenAuth) onOpenAuth();
    if (action === 'open_shop_modal' && onOpenShop) onOpenShop();
    if (action === 'open_teacher_dashboard' && onOpenTeacherDashboard) onOpenTeacherDashboard();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/85 backdrop-blur-md">
      <motion.div
        initial={{ scale: 0.9, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.9, opacity: 0, y: 20 }}
        className="w-full max-w-2xl bg-slate-900 border-2 border-cyan-500/40 rounded-3xl shadow-2xl overflow-hidden flex flex-col h-[90dvh] max-h-[720px]"
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-cyan-900 via-indigo-900 to-purple-900 p-4 sm:p-5 text-white flex items-center justify-between border-b border-cyan-500/30 shrink-0">
          <div className="flex items-center gap-3">
            <span className="text-3xl">🤖</span>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg sm:text-xl font-black">الدعم الفني السريع (Smart AI Support)</h3>
                <span className="text-[10px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-2 py-0.5 rounded-full font-bold">
                  بوت ذكي متصل 24/7
                </span>
              </div>
              <p className="text-xs text-cyan-200">حل فوري للمشاكل التقنية واسترجاع الحسابات وتأكيد الدفع</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 text-white flex items-center justify-center font-bold text-sm cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Tab Selector */}
        <div className="flex border-b border-slate-800 bg-slate-950/60 p-2 gap-2 overflow-x-auto no-scrollbar shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('bot_chat')}
            className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
              activeTab === 'bot_chat' ? 'bg-cyan-600 text-white shadow' : 'bg-slate-800/80 text-slate-300'
            }`}
          >
            <span>💬</span>
            <span>محادثة البوت الذكي</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('new_ticket')}
            className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
              activeTab === 'new_ticket' ? 'bg-cyan-600 text-white shadow' : 'bg-slate-800/80 text-slate-300'
            }`}
          >
            <span>🎫</span>
            <span>فتح تذكرة دعم رسمية</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('my_tickets')}
            className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
              activeTab === 'my_tickets' ? 'bg-cyan-600 text-white shadow' : 'bg-slate-800/80 text-slate-300'
            }`}
          >
            <span>📋</span>
            <span>تذاكري ({myTickets.length})</span>
          </button>
        </div>

        {/* TAB 1: AI SMART BOT CHAT */}
        {activeTab === 'bot_chat' && (
          <div className="flex-1 flex flex-col overflow-hidden">
            {/* Quick Inquiries Pills */}
            <div className="p-2.5 bg-slate-950/80 border-b border-slate-800/80 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
              <span className="text-[10px] text-slate-400 font-bold shrink-0">استفسارات سريعة:</span>
              {[
                'نسيت كلمة المرور وكود OTP',
                'تأكيد الدفع الإلكتروني',
                'قواعد كارت الملك والوزير',
                'شحن طاقة المباريات',
                'اشتراك المعلمين VIP',
              ].map((pill, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleSendMessage(pill)}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-bold text-cyan-200 border border-slate-700 whitespace-nowrap cursor-pointer transition-all"
                >
                  {pill}
                </button>
              ))}
            </div>

            {/* Chat Messages Log */}
            <div className="flex-1 p-4 overflow-y-auto space-y-3.5">
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex flex-col ${m.sender === 'user' ? 'items-start' : 'items-end'}`}
                >
                  <div
                    className={`max-w-[85%] p-3.5 rounded-2xl text-xs sm:text-sm whitespace-pre-wrap leading-relaxed shadow-md ${
                      m.sender === 'user'
                        ? 'bg-gradient-to-r from-purple-700 to-indigo-700 text-white rounded-tr-none'
                        : 'bg-slate-800 border border-cyan-500/30 text-slate-200 rounded-tl-none'
                    }`}
                  >
                    {m.text}
                  </div>

                  {m.suggestedAction && (
                    <button
                      type="button"
                      onClick={() => handleExecuteSuggestedAction(m.suggestedAction)}
                      className="mt-1.5 px-3 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black rounded-lg cursor-pointer shadow transition-all flex items-center gap-1"
                    >
                      <span>الانتقال للشاشة المطلوبة ↗</span>
                    </button>
                  )}
                </div>
              ))}
              {loading && (
                <div className="flex items-center gap-2 text-xs text-slate-400 bg-slate-800/50 p-2.5 rounded-xl w-fit">
                  <div className="w-2 h-2 rounded-full bg-cyan-400 animate-ping" />
                  <span>البوت الذكي يكتب الرد...</span>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Message Input Bar */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendMessage();
              }}
              className="p-3 bg-slate-950 border-t border-slate-800 flex items-center gap-2 shrink-0"
            >
              <input
                type="text"
                value={inputMessage}
                onChange={(e) => setInputMessage(e.target.value)}
                placeholder="اكتب استفسارك للبوت الذكي هنا..."
                className="flex-1 bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
              />
              <button
                type="submit"
                disabled={!inputMessage.trim() || loading}
                className="px-5 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white font-black text-xs sm:text-sm cursor-pointer shadow transition-all"
              >
                إرسال
              </button>
            </form>
          </div>
        )}

        {/* TAB 2: CREATE NEW TICKET */}
        {activeTab === 'new_ticket' && (
          <div className="p-4 sm:p-6 overflow-y-auto space-y-4 flex-1">
            {ticketSuccessNotice && (
              <div className="p-3 bg-emerald-950/80 border border-emerald-500 text-emerald-200 rounded-xl text-xs font-bold text-center">
                {ticketSuccessNotice}
              </div>
            )}

            <form onSubmit={handleCreateTicketSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">تصنيف المشكلة:</label>
                <select
                  value={ticketCategory}
                  onChange={(e) => setTicketCategory(e.target.value as any)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-bold focus:outline-none focus:border-cyan-400"
                >
                  <option value="payment">مشكلة دفع أو رصيد (Paymob / Coins)</option>
                  <option value="account">مشكلة حساب أو استعادة كلمة المرور (OTP)</option>
                  <option value="gameplay">سؤال حول قواعد اللعبة أو كارت الملك والوزير</option>
                  <option value="teacher">لوحة تحكم واشتراك المعلمين (Teacher Dashboard)</option>
                  <option value="other">اقتراح أو مشكلة أخرى</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">عنوان التذكرة:</label>
                <input
                  type="text"
                  required
                  value={ticketSubject}
                  onChange={(e) => setTicketSubject(e.target.value)}
                  placeholder="مثال: لم يتم إضافة العملات بعد الدفع"
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">تفاصيل المشكلة:</label>
                <textarea
                  rows={4}
                  required
                  value={ticketDescription}
                  onChange={(e) => setTicketDescription(e.target.value)}
                  placeholder="اشرح المشكلة بالتفصيل لمساعدتنا في معالجتها فوراً..."
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl p-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-2xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-black text-sm shadow-lg cursor-pointer transition-all disabled:opacity-50"
              >
                {loading ? 'جاري فتح التذكرة...' : 'تسجيل التذكرة الرسمية 🎫'}
              </button>
            </form>
          </div>
        )}

        {/* TAB 3: MY TICKETS LIST */}
        {activeTab === 'my_tickets' && (
          <div className="p-4 sm:p-6 overflow-y-auto space-y-3 flex-1">
            {myTickets.length === 0 ? (
              <div className="text-center py-12 space-y-2 text-slate-400">
                <span className="text-4xl">📋</span>
                <p className="text-sm font-bold text-white">لا توجد تذاكر مسجلة حالياً</p>
                <p className="text-xs">إذا واجهت أي مشكلة يمكنك الضغط على "فتح تذكرة دعم رسمية".</p>
              </div>
            ) : (
              myTickets.map((tkt) => (
                <div key={tkt.id} className="bg-slate-800/80 p-4 rounded-2xl border border-slate-700 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-black text-amber-400">{tkt.id}</span>
                    <span className="text-[10px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-2 py-0.5 rounded-full font-bold">
                      {tkt.status === 'open' ? 'قيد المتابعة ✓' : 'تم الرد'}
                    </span>
                  </div>
                  <h5 className="font-black text-sm text-white">{tkt.subject}</h5>
                  <p className="text-xs text-slate-300 leading-relaxed">{tkt.description}</p>
                  {tkt.aiSuggestedSolution && (
                    <div className="bg-cyan-950/40 border border-cyan-500/30 p-2.5 rounded-xl text-xs text-cyan-200">
                      <span className="font-bold block mb-0.5">رد البوت الذكي الآلي:</span>
                      <span>{tkt.aiSuggestedSolution}</span>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </motion.div>
    </div>
  );
};
