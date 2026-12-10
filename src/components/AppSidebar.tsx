import {
  Home,
  Radio,
  History,
  ClipboardList,
  CheckCircle,
  HardHat,
  Users,
  UploadCloud,
  LineChart,
  ArrowRightLeft,
  X,
} from "lucide-react";
import { NavLink } from "@/components/NavLink";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";

const navItems = [
  { title: "Inicio", url: "/dashboard", icon: Home },
  { title: "GPON Actual", url: "/gpon-actual", icon: LineChart },
  { title: "Histórico (GPON)", url: "/historico-gpon", icon: History },
  { title: "Plan/Construido (POA)", url: "/plan-construido", icon: ClipboardList },
  { title: "OLT Resumen", url: "/olt-resumen", icon: CheckCircle },
  { title: "OLT En Construcción", url: "/olt-construccion", icon: HardHat },
  { title: "OLT Cambio de Tecnología", url: "/olt-cambio-tecnologia", icon: ArrowRightLeft },
];

const AppSidebar = () => {
  const userRole = typeof window !== 'undefined' ? localStorage.getItem("userRole") : null;
  const isAdmin = userRole === "administrador" || userRole === "admin";
  const canUpload = isAdmin || userRole === "gestor de datos";
  const { isMobile, setOpenMobile } = useSidebar();

  const handleNavClick = () => {
    if (isMobile) {
      setOpenMobile(false);
    }
  };

  return (
    <Sidebar>
      <SidebarContent className="pt-2">
        <SidebarGroup>
          <SidebarGroupLabel className="flex justify-between items-center w-full pr-2">
            <span className="font-semibold text-xs uppercase tracking-wider text-muted-foreground">Navegación</span>
            {isMobile && (
              <Button
                variant="ghost"
                size="icon"
                className="h-6 w-6 rounded-full"
                onClick={() => setOpenMobile(false)}
                title="Cerrar menú"
                aria-label="Cerrar menú"
              >
                <X className="h-4 w-4" />
              </Button>
            )}
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {navItems.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton asChild>
                    <NavLink
                      to={item.url}
                      end
                      className="hover:bg-sidebar-accent/50 transition-colors"
                      activeClassName="bg-sidebar-accent text-sidebar-accent-foreground font-medium"
                      onClick={handleNavClick}
                    >
                      <item.icon className="mr-2 h-4 w-4" />
                      <span>{item.title}</span>
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
              {canUpload && (
                <SidebarMenuItem key="Carga de Datos">
                  <SidebarMenuButton asChild>
                    <NavLink
                      to="/carga-datos"
                      end
                      className="hover:bg-sidebar-accent/50 transition-colors"
                      activeClassName="bg-sidebar-accent text-sidebar-accent-foreground font-medium"
                      onClick={handleNavClick}
                    >
                      <UploadCloud className="mr-2 h-4 w-4" />
                      <span>Carga de Datos</span>
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              )}
              {isAdmin && (
                <SidebarMenuItem key="Empleados">
                  <SidebarMenuButton asChild>
                    <NavLink
                      to="/empleados"
                      end
                      className="hover:bg-sidebar-accent/50 transition-colors"
                      activeClassName="bg-sidebar-accent text-sidebar-accent-foreground font-medium"
                      onClick={handleNavClick}
                    >
                      <Users className="mr-2 h-4 w-4" />
                      <span>Empleados</span>
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              )}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
};

export default AppSidebar;
