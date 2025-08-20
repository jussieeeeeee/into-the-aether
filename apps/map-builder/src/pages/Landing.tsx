import React from 'react';
import { useNavigate } from 'react-router-dom';
import './Landing.css';
import headerImage from '../assets/header.png';
import heroLogo from '../assets/logo.png';
import releaseImage from '../assets/release.png';
import launchImage from '../assets/launch.png';

export default function Landing() {
  const navigate = useNavigate();
  return (
    <div className="landing-page">
      
            {/* Header */}
            <header className="site-header">
        <div className="container">
          <img src={require('../assets/logowhite.png')} alt="Masters Canvas Logo" className="logo" />
          <nav className="main-nav">
            <ul>

            </ul>
          </nav>
        </div>
      </header>


      {/* Hero Section */}
      <section
        className="hero"
        style={{
          backgroundImage: `url(${headerImage})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      >
        <div className="container">
          <div className="hero-overlay">
            <button className="launch-button" onClick={() => navigate('/app')}>Get Started</button>
          </div>
        </div>
      </section>

      {/* Hero Content Section */}
      <section className="hero-content-section">
        <div className="container">
          <div className="hero-flex">
            <img src={require('../assets/mockup.png')} alt="App Mockup" className="hero-image" />
            <div className="hero-content">
              <h2>Create battlemaps in minutes, not hours!</h2>
              <p>Masters Canvas gives you all the tools you would ever need to create the perfect battlemap for every occassion.</p>
              <div className="buttons">
                <button onClick={() => navigate('/app')} className="btn">Open Canvas</button>
                <a
                  href={
                    navigator.userAgent.includes("Mac")
                      ? "/downloads/masters-canvas-1.0.0-arm64.dmg"
                      : "/downloads/masters-canvas Setup 1.0.0.exe"
                  }
                  className="btn"
                  download
                >
                  Download for Win/Mac
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Content Section */}
      <section className="content-section">
        <div className="container">
          <h3>Latest News</h3>
          <div className="cards">
            <div className="card">
              <img src={releaseImage} alt="News 1" />
              <h4>Release V1.1.0</h4>
              <p>In the latest release for Masters Canvas we added: New Items, improved performance and minor bug fixes.</p>
            </div>
            <div className="card">
              <img src={launchImage} alt="News 2" />
              <h4>App Launch</h4>
              <p>Today we celebrate the launch of Masters Canvas.</p>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="site-footer">
        <div className="container">
          <p>&copy; 2025 Masters Canvas. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
}