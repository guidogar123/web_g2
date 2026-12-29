'use client';

import React, { useState } from 'react';
import {
    Dialog,
    DialogContent,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Calendar as CalendarIcon, Clock, User, Mail, Phone, Loader2, Sparkles, MessageCircle } from 'lucide-react';
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { cn } from "@/lib/utils";
import { ScheduleSchema } from "@/lib/schemas";

const WSP_NUMBER = '573116783068';
const WSP_MESSAGE = encodeURIComponent('Hola, me gustaría agendar una llamada de consultoría con G2 Intelligence.');

interface ScheduleModalProps {
    isOpen: boolean;
    onClose: () => void;
}

const COOLDOWN_KEY = 'g2_schedule_cooldown';
const BAN_KEY = 'g2_schedule_ban';
const COOLDOWN_MS = 60 * 1000;
const BAN_MS = 5 * 60 * 1000;

export const ScheduleModal = ({ isOpen, onClose }: ScheduleModalProps) => {
    const getAvailableDays = (count: number) => {
        const days = [];
        let current = new Date();

        // Lead time: 2 business days (skipping Sundays)
        let leadCount = 0;
        while (leadCount < 2) {
            current.setDate(current.getDate() + 1);
            if (current.getDay() !== 0) leadCount++;
        }

        while (days.length < count) {
            if (current.getDay() !== 0) {
                days.push(new Date(current));
            }
            current.setDate(current.getDate() + 1);
        }
        return days;
    };

    const availableDays = getAvailableDays(2);
    const [date, setDate] = useState<Date | undefined>(availableDays[0]);
    const [selectedTime, setSelectedTime] = useState<string>("10:00");
    const [loading, setLoading] = useState(false);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [formData, setFormData] = useState({
        nombre: '',
        email: '',
        telefono: '',
        empresa: '',
    });

    const timeSlots: string[] = [];
    for (let hour = 6; hour <= 20; hour++) {
        timeSlots.push(`${hour.toString().padStart(2, '0')}:00`);
        if (hour < 20) timeSlots.push(`${hour.toString().padStart(2, '0')}:30`);
    }

    const checkRateLimit = () => {
        const now = Date.now();
        const banUntil = localStorage.getItem(BAN_KEY);
        const lastSignal = localStorage.getItem(COOLDOWN_KEY);

        if (banUntil && now < parseInt(banUntil)) {
            const remaining = Math.ceil((parseInt(banUntil) - now) / 1000 / 60);
            toast.error(`Actividad limitada. Espera ${remaining} min.`);
            return false;
        }

        if (lastSignal && now - parseInt(lastSignal) < COOLDOWN_MS) {
            localStorage.setItem(BAN_KEY, (now + BAN_MS).toString());
            toast.error("Seguridad activada. Bloqueo de 5 min.");
            return false;
        }
        return true;
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        // Client-side Zod validation (per FORM-03, FORM-04)
        const validation = ScheduleSchema.safeParse({
            nombre: formData.nombre,
            email: formData.email,
            telefono: formData.telefono,
            fecha: date ? date.toISOString() : '',
            hora: selectedTime,
        });
        if (!validation.success) {
            const fieldErrors: Record<string, string> = {};
            validation.error.issues.forEach((issue) => {
                const field = issue.path[0] as string;
                if (!fieldErrors[field]) fieldErrors[field] = issue.message;
            });
            setErrors(fieldErrors);
            return;
        }
        setErrors({});

        // Preserve existing localStorage rate limit check
        if (!checkRateLimit()) return;
        if (!date) return toast.error('Selecciona un día.');

        setLoading(true);
        try {
            // POST to API route — never direct to n8n (per FORM-05)
            const response = await fetch('/api/webhook/n8n/schedule', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    nombre: validation.data.nombre,
                    email: validation.data.email,
                    telefono: validation.data.telefono,
                    fecha: format(date, "PPP", { locale: es }),
                    hora: selectedTime,
                }),
            });

            if (response.ok) {
                toast.success("¡Solicitud enviada! Te confirmaremos la cita por correo.");
                localStorage.setItem(COOLDOWN_KEY, Date.now().toString());
                onClose();
            } else {
                const data = await response.json().catch(() => ({}));
                if (response.status === 429) {
                    toast.error('Demasiados intentos. Espera unos minutos.');
                } else {
                    throw new Error((data as { error?: string }).error ?? 'server error');
                }
            }
        } catch {
            toast.error("Error al agendar. Intenta de nuevo.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className="sm:max-w-[480px] bg-[#0d1117] border-white/10 text-white p-0 overflow-hidden rounded-3xl backdrop-blur-xl">
                <div className="flex flex-col">
                    {/* Header */}
                    <div className="bg-emerald-500/10 p-8 flex flex-col items-center text-center border-b border-white/10">
                        <div className="w-14 h-14 rounded-2xl bg-emerald-500/20 flex items-center justify-center mb-5">
                            <CalendarIcon className="w-7 h-7 text-emerald-400" />
                        </div>
                        <h3 className="text-xl font-bold mb-2">Agenda tu sesión</h3>
                        <p className="text-white/40 text-sm leading-relaxed">
                            Consultoría estratégica de 30 minutos.<br />
                            Escríbenos por WhatsApp y coordinamos.
                        </p>
                        <div className="flex items-center gap-4 mt-5 text-xs text-white/40">
                            <span className="flex items-center gap-1.5"><Clock className="w-3.5 h-3.5 text-emerald-400" /> 30 min</span>
                            <span className="flex items-center gap-1.5"><Sparkles className="w-3.5 h-3.5 text-emerald-400" /> Estrategia IA</span>
                        </div>
                    </div>

                    {/* WhatsApp CTA */}
                    <div className="p-8 flex flex-col items-center gap-4">
                        <a
                            href={`https://wa.me/${WSP_NUMBER}?text=${WSP_MESSAGE}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={onClose}
                            className="w-full flex items-center justify-center gap-3 bg-[#25D366] hover:bg-[#20c05c] text-white font-bold text-base h-14 rounded-2xl transition-all duration-300 shadow-lg shadow-[#25D366]/20"
                        >
                            <MessageCircle className="w-5 h-5" />
                            Chatear por WhatsApp
                        </a>
                        <p className="text-white/20 text-xs">+57 311 678 3068 · Respuesta inmediata</p>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );

    /* FORMULARIO INACTIVO — reactivar cuando se configure el webhook de agendamiento
    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className="sm:max-w-[800px] bg-[#0d1117] border-white/10 text-white p-0 overflow-hidden rounded-3xl backdrop-blur-xl max-h-[90vh] overflow-y-auto">
                <div className="flex flex-col md:flex-row min-h-full">
                    <div className="md:w-[240px] bg-emerald-500/10 p-8 flex flex-col justify-start border-r border-white/10">
                        <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 flex items-center justify-center mb-6">
                            <CalendarIcon className="w-6 h-6 text-emerald-400" />
                        </div>
                        <h3 className="text-xl font-bold mb-4">Agenda tu sesión</h3>
                        <p className="text-white/40 text-xs leading-relaxed mb-8">
                            Consultoría estratégica de 30 minutos.
                        </p>
                        <div className="space-y-4">
                            <div className="flex items-center gap-3 text-xs text-white/50">
                                <Clock className="w-4 h-4 text-emerald-400" />
                                <span>30 min</span>
                            </div>
                            <div className="flex items-center gap-3 text-xs text-white/50">
                                <Sparkles className="w-4 h-4 text-emerald-400" />
                                <span>Estrategia IA</span>
                            </div>
                        </div>
                    </div>

                    <div className="flex-1 p-8 bg-black/40">
                        <form onSubmit={handleSubmit} className="space-y-6">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div className="space-y-1.5">
                                    <Label className="text-[10px] uppercase tracking-widest text-white/30 font-bold">Concepto / Nombre</Label>
                                    <div className="relative">
                                        <User className="absolute left-3 top-3 w-4 h-4 text-white/20" />
                                        <Input placeholder="Tu nombre" value={formData.nombre}
                                            onChange={(e) => setFormData({ ...formData, nombre: e.target.value })}
                                            required className="pl-10 bg-white/5 border-white/10 h-11 rounded-xl" />
                                    </div>
                                    {errors.nombre && <p className="text-red-400 text-xs mt-1">{errors.nombre}</p>}
                                </div>
                                <div className="space-y-1.5">
                                    <Label className="text-[10px] uppercase tracking-widest text-white/30 font-bold">Email Corporativo</Label>
                                    <div className="relative">
                                        <Mail className="absolute left-3 top-3 w-4 h-4 text-white/20" />
                                        <Input type="email" placeholder="tu@empresa.com" value={formData.email}
                                            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                                            required className="pl-10 bg-white/5 border-white/10 h-11 rounded-xl" />
                                    </div>
                                    {errors.email && <p className="text-red-400 text-xs mt-1">{errors.email}</p>}
                                </div>
                                <div className="space-y-1.5">
                                    <Label className="text-[10px] uppercase tracking-widest text-white/30 font-bold">Teléfono / WhatsApp</Label>
                                    <div className="relative">
                                        <Phone className="absolute left-3 top-3 w-4 h-4 text-white/20" />
                                        <Input type="tel" placeholder="+57..." value={formData.telefono}
                                            onChange={(e) => setFormData({ ...formData, telefono: e.target.value })}
                                            required className="pl-10 bg-white/5 border-white/10 h-11 rounded-xl" />
                                    </div>
                                    {errors.telefono && <p className="text-red-400 text-xs mt-1">{errors.telefono}</p>}
                                </div>
                            </div>
                            <div className="space-y-6 pt-4 border-t border-white/5">
                                <div className="space-y-3">
                                    <Label className="text-[10px] uppercase tracking-widest text-white/30 font-bold block">1. Escoge el día</Label>
                                    <div className="flex gap-3">
                                        {availableDays.map((d) => (
                                            <button key={d.toISOString()} type="button" onClick={() => setDate(d)}
                                                className={cn("flex-1 p-4 rounded-xl border transition-all duration-300 flex flex-col items-center gap-1",
                                                    date?.toDateString() === d.toDateString()
                                                        ? "bg-emerald-500/20 border-emerald-500 text-emerald-400"
                                                        : "bg-white/5 border-white/10 text-white/40 hover:bg-white/10")}>
                                                <span className="text-[9px] uppercase tracking-tighter font-bold opacity-60">{format(d, "EEEE", { locale: es })}</span>
                                                <span className="text-lg font-bold">{format(d, "d 'de' MMM", { locale: es })}</span>
                                            </button>
                                        ))}
                                    </div>
                                </div>
                                <div className="space-y-4">
                                    <Label className="text-[10px] uppercase tracking-widest text-white/30 font-bold block">2. Escoge el horario (6AM - 8PM)</Label>
                                    <div className="grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-8 gap-2 max-h-[180px] overflow-y-auto pr-2">
                                        {timeSlots.map((time) => (
                                            <button key={time} type="button" onClick={() => setSelectedTime(time)}
                                                className={cn("h-9 text-[11px] font-medium rounded-lg transition-all border",
                                                    selectedTime === time
                                                        ? "bg-emerald-500 border-emerald-500 text-white"
                                                        : "bg-white/5 border-white/10 text-white/30 hover:bg-white/10 hover:text-white")}>
                                                {time}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </div>
                            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-5 bg-emerald-500/5 border border-emerald-500/20 rounded-2xl">
                                <div className="text-center sm:text-left">
                                    <span className="text-white/30 block uppercase text-[9px] tracking-widest mb-1">Tu sesión:</span>
                                    {date && <span className="text-emerald-400 font-bold text-base">{format(date, "d 'de' MMMM", { locale: es })} @ {selectedTime} hs</span>}
                                </div>
                                <Button type="submit" disabled={loading}
                                    className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-500 text-white px-8 h-12 rounded-xl font-bold transition-all duration-300">
                                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Solicitar cita"}
                                </Button>
                            </div>
                        </form>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
    */
};

export default ScheduleModal;
