import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Users, Plus, MoreVertical, Edit2, Trash2, Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";

interface Usuario {
    id: number;
    nombre: string;
    email: string;
    rol: string;
    created_at: string;
}

const Empleados = () => {
    const queryClient = useQueryClient();
    const [isCreateOpen, setIsCreateOpen] = useState(false);
    const [isEditOpen, setIsEditOpen] = useState(false);
    const [selectedUser, setSelectedUser] = useState<Usuario | null>(null);
    const navigate = useNavigate();

    const userRole = localStorage.getItem("userRole");

    // Redirigir si no es administrador
    if (userRole !== "administrador" && userRole !== "admin") {
        window.location.href = "/dashboard";
        return null;
    }

    // Form states
    const [nombre, setNombre] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [rol, setRol] = useState("empleado");
    const [showPassword, setShowPassword] = useState(false);

    useEffect(() => {
        setShowPassword(false);
    }, [isCreateOpen, isEditOpen]);

    const { data: usuarios = [], isLoading, error } = useQuery({
        queryKey: ["usuarios"],
        queryFn: async () => {
            const response = await fetch('/api/usuarios');
            if (!response.ok) throw new Error("Error obteniendo usuarios");
            const data = await response.json();
            return (data || []) as Usuario[];
        },
    });

    const createMutation = useMutation({
        mutationFn: async (newUser: any) => {
            const res = await fetch('/api/usuarios', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(newUser),
            });
            if (!res.ok) {
                const err = await res.json();
                throw new Error(err.error || "Error al crear");
            }
            return res.json();
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["usuarios"] });
            toast.success("Usuario creado exitosamente");
            setIsCreateOpen(false);
            resetForm();
        },
        onError: (err: any) => toast.error(err.message),
    });

    const updateMutation = useMutation({
        mutationFn: async ({ id, data }: { id: number, data: any }) => {
            const res = await fetch(`/api/usuarios/${id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data),
            });
            if (!res.ok) {
                const err = await res.json();
                throw new Error(err.error || "Error al actualizar");
            }
            return res.json();
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["usuarios"] });
            toast.success("Usuario actualizado exitosamente");
            setIsEditOpen(false);
            resetForm();
        },
        onError: (err: any) => toast.error(err.message),
    });

    const deleteMutation = useMutation({
        mutationFn: async (id: number) => {
            const res = await fetch(`/api/usuarios/${id}`, { method: 'DELETE' });
            if (!res.ok) throw new Error("Error al eliminar");
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["usuarios"] });
            toast.success("Usuario eliminado exitosamente");
        },
        onError: () => toast.error("Error al eliminar el usuario"),
    });

    const resetForm = () => {
        setNombre("");
        setEmail("");
        setPassword("");
        setRol("empleado");
        setSelectedUser(null);
        setShowPassword(false);
    };

    const handleEditClick = (user: Usuario) => {
        setSelectedUser(user);
        setNombre(user.nombre);
        setEmail(user.email);
        setPassword(""); // Keep blank unless they want to change it
        setRol(user.rol);
        setIsEditOpen(true);
    };

    const handleCreateSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!email.includes('@')) {
            toast.error("Ingresa un correo electrónico válido");
            return;
        }
        createMutation.mutate({ nombre, email, password_hash: password, rol });
    };

    const handleEditSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedUser) return;
        if (!email.includes('@')) {
            toast.error("Ingresa un correo electrónico válido");
            return;
        }

        // Alerta de confirmación si se está cambiando la contraseña
        if (password && !confirm("¿De verdad quieres cambiar la contraseña de este usuario?")) {
            return;
        }

        const updateData: any = { nombre, email, rol };
        if (password) updateData.password_hash = password;
        updateMutation.mutate({ id: selectedUser.id, data: updateData });
    };

    const handleDelete = (id: number) => {
        if (confirm("¿Estás seguro de que deseas eliminar este usuario? Esta acción no se puede deshacer.")) {
            deleteMutation.mutate(id);
        }
    };

    return (
        <div className="-m-6 min-h-[calc(100vh-3.5rem)] p-6 bg-background">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between mb-6 gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-foreground">Gestión de Empleados</h1>
                    <p className="text-muted-foreground text-sm mt-1">
                        Administración de usuarios que tienen acceso al sistema
                    </p>
                </div>
                <Button
                    onClick={() => { resetForm(); setIsCreateOpen(true); }}
                    className="bg-primary hover:bg-primary/90"
                >
                    <Plus className="w-4 h-4 mr-2" />
                    Añadir Usuario
                </Button>
            </div>

            <Card className="border-border bg-card">
                <CardHeader className="pb-3 flex flex-row items-center gap-2">
                    <Users className="w-5 h-5 text-primary" />
                    <CardTitle className="text-lg font-semibold text-foreground">Lista de Empleados</CardTitle>
                </CardHeader>
                <CardContent>
                    {isLoading ? (
                        <div className="flex justify-center p-8">
                            <span className="w-8 h-8 border-4 border-primary/30 border-t-primary rounded-full animate-spin" />
                        </div>
                    ) : error ? (
                        <p className="text-destructive text-center py-10">Ups, hubo un error al cargar la información.</p>
                    ) : (
                        <div className="rounded-md border border-border overflow-hidden">
                            <Table>
                                <TableHeader className="bg-muted/50">
                                    <TableRow>
                                        <TableHead>#</TableHead>
                                        <TableHead>Nombre</TableHead>
                                        <TableHead>Correo Electrónico</TableHead>
                                        <TableHead>Rol</TableHead>
                                        <TableHead>Fecha de Creación</TableHead>
                                        <TableHead className="w-[80px] text-right">Acciones</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {usuarios.map((user, index) => (
                                        <TableRow key={user.id}>
                                            <TableCell className="font-medium text-foreground">{index + 1}</TableCell>
                                            <TableCell className="text-foreground">{user.nombre}</TableCell>
                                            <TableCell className="text-muted-foreground">{user.email}</TableCell>
                                            <TableCell>
                                                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium capitalize ${(user.rol === 'administrador' || user.rol === 'admin')
                                                    ? 'bg-primary/15 text-primary border border-primary/20'
                                                    : 'bg-muted text-muted-foreground border border-border'
                                                    }`}>
                                                    {user.rol}
                                                </span>
                                            </TableCell>
                                            <TableCell className="text-muted-foreground text-sm">
                                                {new Date(user.created_at).toLocaleDateString()}
                                            </TableCell>
                                            <TableCell className="text-right">
                                                <DropdownMenu>
                                                    <DropdownMenuTrigger asChild>
                                                        <Button variant="ghost" className="h-8 w-8 p-0">
                                                            <MoreVertical className="h-4 w-4" />
                                                        </Button>
                                                    </DropdownMenuTrigger>
                                                    <DropdownMenuContent align="end">
                                                        <DropdownMenuItem onClick={() => handleEditClick(user)}>
                                                            <Edit2 className="mr-2 h-4 w-4" />
                                                            <span>Editar</span>
                                                        </DropdownMenuItem>
                                                        <DropdownMenuItem
                                                            className="text-red-600 dark:text-red-400 focus:text-red-600 dark:focus:text-red-400 focus:bg-red-50 dark:focus:bg-red-950/50 cursor-pointer"
                                                            onClick={() => handleDelete(user.id)}
                                                        >
                                                            <Trash2 className="mr-2 h-4 w-4 text-red-600 dark:text-red-400" />
                                                            <span className="font-medium">Eliminar</span>
                                                        </DropdownMenuItem>
                                                    </DropdownMenuContent>
                                                </DropdownMenu>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                    {usuarios.length === 0 && (
                                        <TableRow>
                                            <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                                                No hay usuarios registrados
                                            </TableCell>
                                        </TableRow>
                                    )}
                                </TableBody>
                            </Table>
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* CREATE DIALOG */}
            <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Crear Nuevo Usuario</DialogTitle>
                    </DialogHeader>
                    <form onSubmit={handleCreateSubmit} className="space-y-4">
                        <div className="space-y-2">
                            <Label htmlFor="nombre">Nombre Completo</Label>
                            <Input id="nombre" required value={nombre} onChange={e => setNombre(e.target.value)} />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="email">Correo Electrónico</Label>
                            <Input id="email" type="email" required value={email} onChange={e => setEmail(e.target.value)} />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="password">Contraseña</Label>
                            <div className="relative">
                                <Input 
                                    id="password" 
                                    type={showPassword ? "text" : "password"} 
                                    required 
                                    value={password} 
                                    onChange={e => setPassword(e.target.value)} 
                                    className="pr-10"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword(prev => !prev)}
                                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                                >
                                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                </button>
                            </div>
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="rol">Rol</Label>
                            <Select value={rol} onValueChange={setRol}>
                                <SelectTrigger>
                                    <SelectValue placeholder="Selecciona un rol" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="viewer">Viewer (Solo Lectura)</SelectItem>
                                    <SelectItem value="empleado">Empleado</SelectItem>
                                    <SelectItem value="gestor de datos">Gestor de Datos</SelectItem>
                                    <SelectItem value="admin">Admin</SelectItem>
                                    <SelectItem value="administrador">Administrador</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        <DialogFooter className="mt-6">
                            <Button type="button" variant="outline" onClick={() => setIsCreateOpen(false)}>Cancelar</Button>
                            <Button type="submit" disabled={createMutation.isPending}>
                                {createMutation.isPending ? "Creando..." : "Crear Usuario"}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* EDIT DIALOG */}
            <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Editar Usuario</DialogTitle>
                    </DialogHeader>
                    <form onSubmit={handleEditSubmit} className="space-y-4">
                        <div className="space-y-2">
                            <Label htmlFor="edit-nombre">Nombre Completo</Label>
                            <Input id="edit-nombre" required value={nombre} onChange={e => setNombre(e.target.value)} />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="edit-email">Correo Electrónico</Label>
                            <Input id="edit-email" type="email" required value={email} onChange={e => setEmail(e.target.value)} />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="edit-password">Nueva Contraseña <span className="text-muted-foreground font-normal text-xs">(Dejar en blanco para mantener actual)</span></Label>
                            <div className="relative">
                                <Input 
                                    id="edit-password" 
                                    type={showPassword ? "text" : "password"} 
                                    value={password} 
                                    onChange={e => setPassword(e.target.value)} 
                                    className="pr-10"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword(prev => !prev)}
                                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                                >
                                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                </button>
                            </div>
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="edit-rol">Rol</Label>
                            <Select value={rol} onValueChange={setRol}>
                                <SelectTrigger>
                                    <SelectValue placeholder="Selecciona un rol" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="viewer">Viewer (Solo Lectura)</SelectItem>
                                    <SelectItem value="empleado">Empleado</SelectItem>
                                    <SelectItem value="gestor de datos">Gestor de Datos</SelectItem>
                                    <SelectItem value="admin">Admin</SelectItem>
                                    <SelectItem value="administrador">Administrador</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        <DialogFooter className="mt-6">
                            <Button type="button" variant="outline" onClick={() => setIsEditOpen(false)}>Cancelar</Button>
                            <Button type="submit" disabled={updateMutation.isPending}>
                                {updateMutation.isPending ? "Guardando..." : "Guardar Cambios"}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </div>
    );
};

export default Empleados;
