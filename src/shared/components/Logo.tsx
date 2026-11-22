/** Logo Bản Nháp Phác Nghề. variant "white" cho nền xanh, "blue" cho nền trắng. */
export function Logo({ variant = "white", className = "" }: { variant?: "white" | "blue"; className?: string }) {
  return (
    <img
      src={variant === "white" ? "/brand/logo-white.png" : "/brand/logo-blue.png"}
      alt="Bản Nháp Phác Nghề"
      className={className}
      draggable={false}
    />
  );
}
