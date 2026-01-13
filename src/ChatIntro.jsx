import React from "react";
import "./App.css"; // reuse same CSS

const ChatIntro = ({ onStart, onClose }) => {
    return (
        <div className="chatbot-wrapper">
            <div className="chatbot-box intro-box">

                {/* HEADER */}
                <div className="chat-header">
                    <div className="header-left">
                        <img src="/images.jfif" alt="logo" className="profile-img" />
                        <div className="header-text">
                            <span className="header-name">Indian Railways</span>
                            <span className="header-subtitle">
                                Official Railway Assistance System
                            </span>
                        </div>
                    </div>

                    <div className="header-actions">
                        <button className="close-btn" onClick={onClose}>✕</button>
                    </div>
                </div>

                {/* INTRO BODY */}
                <div className="intro-body">
                    <h2>Hello</h2>
                    <h3>I’m Railway Assistant</h3>

                    <div className="intro-avatar">
                        <img
                            src="/robot-assistant.png"
                            alt="Chatbot Avatar"
                        />
                    </div>

                    <p>How can I help you today?</p>

                    <button className="intro-start-btn" onClick={onStart}>
                        I want to know !
                    </button>
                </div>





            </div>
        </div>
    );
};

export default ChatIntro;
