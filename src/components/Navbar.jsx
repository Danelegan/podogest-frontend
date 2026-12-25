import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import './Navbar.css'

// En la landing, onOpenBooking abre el modal y los enlaces bajan a cada sección.
// Sin él (páginas legales), los enlaces llevan a la landing y "Reservar hora" a /reservar.
function Navbar({ onOpenBooking }) {
  const isLanding = Boolean(onOpenBooking)
  const home = isLanding ? '' : '/'
  const [isOpen, setIsOpen] = useState(false)
  const toggleRef = useRef(null)

  const closeMenu = () => setIsOpen(false)

  const handleBookingClick = () => {
    closeMenu()
    onOpenBooking()
  }

  // Escape cierra el menú móvil y devuelve el foco al botón que lo abrió.
  useEffect(() => {
    if (!isOpen) return undefined
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setIsOpen(false)
        toggleRef.current?.focus()
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isOpen])

  return (
    <header className="navbar">
      <div className="navbar__container">
        {isLanding ? (
          <a href="#top" className="navbar__logo" onClick={closeMenu}>
            <img src="/logo.jpeg" alt="Pasos Saludables" className="navbar__logo-img" />
          </a>
        ) : (
          <Link to="/" className="navbar__logo">
            <img src="/logo.jpeg" alt="Pasos Saludables, ir al inicio" className="navbar__logo-img" />
          </Link>
        )}

        <button
          ref={toggleRef}
          type="button"
          className={`navbar__toggle ${isOpen ? 'is-active' : ''}`}
          onClick={() => setIsOpen((prev) => !prev)}
          aria-label={isOpen ? 'Cerrar menú de navegación' : 'Abrir menú de navegación'}
          aria-expanded={isOpen}
          aria-controls="navbar-menu"
        >
          <span></span>
          <span></span>
          <span></span>
        </button>

        <nav id="navbar-menu" className={`navbar__nav ${isOpen ? 'is-open' : ''}`}>
          <ul className="navbar__links">
            <li>
              <a href={`${home}#servicios`} onClick={closeMenu}>Servicios</a>
            </li>
            <li>
              <a href={`${home}#nosotros`} onClick={closeMenu}>Nosotros</a>
            </li>
            <li>
              <a href="#contacto" onClick={closeMenu}>Contacto</a>
            </li>
          </ul>
          {isLanding ? (
            <button
              type="button"
              className="navbar__cta"
              onClick={handleBookingClick}
            >
              Reservar hora
            </button>
          ) : (
            <Link to="/reservar" className="navbar__cta navbar__cta--link" onClick={closeMenu}>
              Reservar hora
            </Link>
          )}
        </nav>
      </div>
    </header>
  )
}

export default Navbar
