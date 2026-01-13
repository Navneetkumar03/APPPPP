import React, { useState, useRef, useEffect, useCallback } from "react";
import "./App.css";
import ChatIntro from "./ChatIntro";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

const API_BASE = "http://localhost:5000";

const App = () => {
  const getTime = () =>
    new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  const [messages, setMessages] = useState([]);
  const [chatStage, setChatStage] = useState("closed");
  const [selectionPath, setSelectionPath] = useState({});
  const [finalSelections, setFinalSelections] = useState({});
  console.log("finalselection", finalSelections)
  const [tempLocationSelection, setTempLocationSelection] = useState([]);
  const [isTyping, setIsTyping] = useState(false);
  const [activeColumn, setActiveColumn] = useState(null);
  const [activeLocationColumn, setActiveLocationColumn] = useState(null);
  const [lastTableData, setLastTableData] = useState(null);
  const [lastQuerySignature, setLastQuerySignature] = useState(null);
  const [input, setInput] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [skipScroll, setSkipScroll] = useState(false);
  const [showContinuePopup, setShowContinuePopup] = useState(false); // kept
  const [disabledOptions, setDisabledOptions] = useState([]); // ✅ NEW

  const chatBodyRef = useRef(null);

  /* ---------- SCROLL ---------- */
  useEffect(() => {
    if (skipScroll) {
      setSkipScroll(false);
      return;
    }

    chatBodyRef.current?.scrollTo({
      top: chatBodyRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, isTyping]);

  /* ---------- HELPERS ---------- */
  const addMessage = (sender, type, payload) =>
    setMessages((prev) => [
      ...prev,
      { sender, type, ...payload, time: getTime() },
    ]);

  const addBotText = (text) => addMessage("bot", "text", { text });
  const addBotOptions = (options) =>
    addMessage("bot", "options", { options });
  const addBotTable = (tableData) =>
    addMessage("bot", "table", { tableData: structuredClone(tableData) });

  const getSelectedType = (option) => {
    if (option === "Bridge") return "root";
    if (["Category", "Structure Type", "Overstressed"].includes(option))
      return "column";
    if (["Railway", "Division", "Section_station"].includes(option))
      return "location";
    return "value";
  };

  /* ---------- OPTION CLICK ---------- */
  const handleOptionClick = async (option) => {
    // handle continue buttons
    if (option === "Yes") return handleContinueYes();
    if (option === "No") return handleContinueNo();

    addMessage("user", "text", { text: option });
    setDisabledOptions((prev) => [...new Set([...prev, option])]); // ✅ disable

    if (option === "Track") {
      addBotText("Please select a valid option.");
      return;
    }

    const selectedType = getSelectedType(option);
    let updatedPath = { ...selectionPath };

    if (selectedType === "column") setActiveColumn(option);

    if (selectedType === "value" && activeColumn) {
      updatedPath[activeColumn] = option;
      setActiveColumn(null);
    }

    if (selectedType === "location") {
      setActiveLocationColumn(option);
      setTempLocationSelection([]);
    }

    if (selectedType === "value" && activeLocationColumn) {
      setTempLocationSelection((prev) =>
        prev.includes(option) ? prev : [...prev, option]
      );
      setSkipScroll(true);
      return;
    }

    setSelectionPath(updatedPath);
    setIsTyping(true);

    try {
      const res = await fetch(`${API_BASE}/get-options`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          selected_option: option,
          selection_path: updatedPath,
        }),
      });

      const data = await res.json();
      console.log("data showed", data)
      setIsTyping(false);

      if (data.next_options?.length > 0) {
        addBotText("Please select one of the following:");
        addBotOptions(data.next_options);
      }
    } catch {
      setIsTyping(false);
      addBotText("❌ Backend connection error.");
    }
  };

  /* ---------- FINAL SUBMIT ---------- */
  const handleSend = useCallback(async () => {
    if (isSending) return;

    setIsSending(true);
    setIsTyping(true);

    const updatedSelectionPath = {
      ...selectionPath,
      ...(activeLocationColumn && tempLocationSelection.length > 0
        ? { [activeLocationColumn]: tempLocationSelection }
        : {}),
    };

    try {
      const res = await fetch(`${API_BASE}/get-response`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ selection_path: updatedSelectionPath }),
      });

      const data = await res.json();
      setIsTyping(false);
      setIsSending(false);

      const signature = JSON.stringify(updatedSelectionPath);

      if (signature === lastQuerySignature) {
        addBotText("No new data available.");
      } else if (data.data?.length) {
        addBotText(`Found ${data.rowCount} bridge records.`);
        addBotTable(data);

        // ✅ continue as normal bot message
        addBotText("Do you want to continue?");
        addBotOptions(["Yes", "No"]);

        setLastQuerySignature(signature);
        setLastTableData(data.data);
        setFinalSelections(data)
      } else {
        addBotText("No records found.");
      }
    } catch {
      setIsTyping(false);
      setIsSending(false);
      addBotText("❌ Backend error.");
    }
  }, [selectionPath, tempLocationSelection, activeLocationColumn, isSending]);

  /* ---------- CONTINUE ---------- */
  const handleContinueYes = () => {
    setSelectionPath({});
    setFinalSelections({});
    setTempLocationSelection([]);
    setActiveColumn(null);
    setActiveLocationColumn(null);
    setLastTableData(null);
    setLastQuerySignature(null);
    setDisabledOptions([]); // ✅ reset disabled

    addBotText("Please choose an option:");
    addBotOptions(["Bridge", "Track"]);
  };

  const handleContinueNo = () => {
    setChatStage("closed");
    setShowContinuePopup(false);

    setSelectionPath({});
    setFinalSelections({});
    setTempLocationSelection([]);
    setActiveColumn(null);
    setActiveLocationColumn(null);
    setLastTableData(null);
    setLastQuerySignature(null); // reset signature

    setIsTyping(false);
    setIsSending(false);
  };

  /* ---------- PDF ---------- */
  const downloadTablePDF = (tableData) => {
    if (!tableData?.data) return;

    const doc = new jsPDF({
      orientation: "landscape",
      unit: "pt",
      format: "a3",
    });

    const columns = tableData.columns.map((col) => ({
      header: col.replace(/_/g, " ").toUpperCase(), // optional: uppercase headers
      dataKey: col,
    }));

    autoTable(doc, {
      columns,
      body: tableData.data,
      startY: 40,

      styles: {
        halign: "center",      // ✅ CENTER everything (header + body)
        overflow: "linebreak",
        cellWidth: "wrap",
      },

      headStyles: {
        fillColor: [30, 136, 229],
        textColor: 255,
        fontStyle: "bold",
        fontSize: 10,
      },

      bodyStyles: {
        fontSize: 9,
        textColor: [33, 33, 33],
        lineColor: [200, 200, 200],
        lineWidth: 0.5,
        cellPadding: 6,
      },

      alternateRowStyles: {
        fillColor: [245, 245, 245],
      },

      tableLineColor: [50, 50, 50],
      tableLineWidth: 0.5,
    });


    doc.save("Bridge_Data.pdf");
  };


  /* ---------- UI ---------- */
  return (
    <>
      {chatStage === "closed" && (
        <button
          className="chat-launcher"
          onClick={() => {
            setChatStage("intro");
            setMessages([]);
            setSelectionPath({});
            setFinalSelections({});
            setTempLocationSelection([]);
            setDisabledOptions([]); // ✅ reset disabled options
          }}
        >
          💬 Chat with IR
        </button>
      )}

      {chatStage === "intro" && (
        <ChatIntro
          onStart={() => {
            setChatStage("chat");
            addBotText("👋 Welcome to Indian Railways");
            addBotOptions(["Bridge", "Track"]);
          }}
          onClose={() => setChatStage("closed")}
        />
      )}

      {chatStage === "chat" && (
        <div className="chatbot-wrapper">
          <div className="chatbot-box">
            <div className="chat-header">
              <div className="header-left">
                <img src="/images.jfif" alt="logo" className="profile-img" />
                <div className="header-text">
                  <span className="header-name">Indian Railways</span>
                  <span className="header-subtitle">
                    Railway Data Assistant System
                  </span>
                </div>
              </div>
              <button
                className="close-btn"
                onClick={() => {
                  setChatStage("closed");
                  setShowContinuePopup(false);

                  setSelectionPath({});
                  setFinalSelections({});
                  setTempLocationSelection([]);
                  setActiveColumn(null);
                  setActiveLocationColumn(null);
                  setLastTableData(null);
                  setLastQuerySignature(null); // reset signature

                  setIsTyping(false);
                  setIsSending(false);
                }}
              >
                ✕
              </button>

            </div>

            <div className="chat-body" ref={chatBodyRef}>
              {messages.map((msg, i) => {
                if (msg.type === "text")
                  return (
                    <div
                      key={i}
                      className={msg.sender === "user" ? "user-msg" : "bot-msg"}
                    >
                      {msg.text}
                    </div>
                  );

                if (msg.type === "options")
                  return (
                    <div key={i} className="options-bubble">
                      {msg.options.map((opt, idx) => (
                        <button
                          key={idx}
                          className="question-btn"
                          onClick={() => handleOptionClick(opt)}
                          disabled={disabledOptions.includes(opt)} // ✅ disable
                          style={{
                            opacity: disabledOptions.includes(opt) ? 0.5 : 1,
                            cursor: disabledOptions.includes(opt)
                              ? "not-allowed"
                              : "pointer",
                          }}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  );

                if (msg.type === "table") {
                  const { tableData } = msg;
                  return (
                    <div key={i} className="bot-msg table-wrapper">
                      <button
                        className="download-btn"
                        onClick={() => downloadTablePDF(tableData)}
                      >
                        ⬇ Download
                      </button>

                      <div className="table-scroll-container">
                        <table className="data-table">
                          <thead>
                            <tr>
                              {tableData.columns.map((col) => (
                                <th key={col}>
                                  {col.replace(/_/g, " ")}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {tableData.data.map((row, ri) => (
                              <tr key={ri}>
                                {tableData.columns.map((col) => (
                                  <td key={col}>{row[col]}</td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  );
                }

                return null;
              })}

              {isTyping && <div className="bot-msg">Typing…</div>}

              {/* ✅ EXISTING POPUP — NOT REMOVED */}
              {showContinuePopup && (
                <div className="bot-msg continue-inline-msg">
                  <span>Do you want to continue?</span>
                  <button onClick={handleContinueYes}>Yes</button>
                  <button onClick={handleContinueNo}>No</button>
                </div>
              )}
            </div>

            <div className="chat-footer">
              <input
                value={input}
                disabled
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSend()}
                placeholder="Select options, then click ➤"
              />
              <button onClick={handleSend}>➤</button>
            </div>
          </div>
        </div>
      )}
    </>
  );


};

export default App;





















// import React, { useState, useRef, useEffect, useCallback } from "react";
// import "./App.css";
// import ChatIntro from "./ChatIntro";
// import jsPDF from "jspdf";
// import autoTable from "jspdf-autotable";

// const API_BASE = "http://localhost:5000";

// const App = () => {
//   const getTime = () =>
//     new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

//   const [messages, setMessages] = useState([]);
//   const [chatStage, setChatStage] = useState("closed");
//   const [selectionPath, setSelectionPath] = useState({});
//   const [finalSelections, setFinalSelections] = useState({});
//   const [tempLocationSelection, setTempLocationSelection] = useState([]);
//   const [isTyping, setIsTyping] = useState(false);
//   const [activeColumn, setActiveColumn] = useState(null);
//   const [activeLocationColumn, setActiveLocationColumn] = useState(null);
//   const [lastTableData, setLastTableData] = useState(null);
//   const [lastQuerySignature, setLastQuerySignature] = useState(null); // ✅ new
//   const [input, setInput] = useState("");
//   const [isSending, setIsSending] = useState(false);
//   const [skipScroll, setSkipScroll] = useState(false);
//   const [showContinuePopup, setShowContinuePopup] = useState(false);

//   const chatBodyRef = useRef(null);

//   /* ---------- SCROLL ---------- */
//   useEffect(() => {
//     if (skipScroll) {
//       setSkipScroll(false);
//       return;
//     }

//     chatBodyRef.current?.scrollTo({
//       top: chatBodyRef.current.scrollHeight,
//       behavior: "smooth",
//     });
//   }, [messages, isTyping, showContinuePopup]);

//   /* ---------- HELPERS ---------- */
//   const addMessage = (sender, type, payload) =>
//     setMessages((prev) => [
//       ...prev,
//       { sender, type, ...payload, time: getTime() },
//     ]);

//   const addBotText = (text) => addMessage("bot", "text", { text });
//   const addBotOptions = (options) =>
//     addMessage("bot", "options", { options });
//   const addBotTable = (tableData) =>
//     addMessage("bot", "table", { tableData: structuredClone(tableData) });

//   const getSelectedType = (option) => {
//     if (option === "Bridge") return "root";
//     if (["Category", "Structure Type", "Overstressed"].includes(option))
//       return "column";
//     if (["Railway", "Division", "Section_station"].includes(option))
//       return "location";
//     return "value";
//   };

//   /* ---------- OPTION CLICK ---------- */
//   const handleOptionClick = async (option) => {
//     addMessage("user", "text", { text: option });

//     if (option === "Track") {
//       addBotText("Please select a valid option.");
//       return;
//     }

//     const selectedType = getSelectedType(option);
//     let updatedPath = { ...selectionPath };

//     if (selectedType === "column") setActiveColumn(option);

//     if (selectedType === "value" && activeColumn) {
//       updatedPath[activeColumn] = option;
//       setActiveColumn(null);
//     }

//     if (selectedType === "location") {
//       setActiveLocationColumn(option);
//       setTempLocationSelection([]);
//     }

//     if (selectedType === "value" && activeLocationColumn) {
//       setTempLocationSelection((prev) =>
//         prev.includes(option) ? prev : [...prev, option]
//       );
//       setSkipScroll(true);
//       return;
//     }

//     setSelectionPath(updatedPath);
//     setIsTyping(true);

//     try {
//       const res = await fetch(`${API_BASE}/get-options`, {
//         method: "POST",
//         headers: { "Content-Type": "application/json" },
//         body: JSON.stringify({
//           selected_option: option,
//           selection_path: updatedPath,
//         }),
//       });

//       const data = await res.json();
//       setIsTyping(false);

//       if (data.next_options?.length > 0) {
//         addBotText("Please select one of the following:");
//         addBotOptions(data.next_options);
//       }
//     } catch {
//       setIsTyping(false);
//       addBotText("❌ Backend connection error.");
//     }
//   };

//   /* ---------- VALIDATION ---------- */
//   const hasValidSelection = () =>
//     Object.values(selectionPath).some(
//       (v) => typeof v === "string" && v.trim() !== ""
//     ) || tempLocationSelection.length > 0;

//   /* ---------- QUERY SIGNATURE ---------- */
//   const getQuerySignature = (selectionPath) => {
//     const sortedKeys = Object.keys(selectionPath).sort();
//     const sortedSelection = {};
//     for (let key of sortedKeys) {
//       sortedSelection[key] = selectionPath[key];
//     }
//     return JSON.stringify(sortedSelection);
//   };

//   /* ---------- FINAL SUBMIT ---------- */
//   const handleSend = useCallback(async () => {
//     if (!hasValidSelection()) {
//       addBotText("⚠️ Please enter/select a correct option.");
//       return;
//     }

//     if (isSending) return;
//     setIsSending(true);
//     setIsTyping(true);

//     const updatedSelectionPath = {
//       ...selectionPath,
//       ...(activeLocationColumn && tempLocationSelection.length > 0
//         ? { [activeLocationColumn]: tempLocationSelection }
//         : {}),
//     };

//     setSelectionPath(updatedSelectionPath);
//     setFinalSelections(updatedSelectionPath);
//     setTempLocationSelection([]);

//     try {
//       const res = await fetch(`${API_BASE}/get-response`, {
//         method: "POST",
//         headers: { "Content-Type": "application/json" },
//         body: JSON.stringify({ selection_path: updatedSelectionPath }),
//       });

//       const data = await res.json();
//       setIsTyping(false);
//       setIsSending(false);

//       // ✅ NEW: Use query signature instead of lastTableData string
//       const currentSignature = getQuerySignature(updatedSelectionPath);

//       if (currentSignature === lastQuerySignature) {
//         addBotText("No new data available.");
//       } else if (data.data?.length) {
//         addBotText(`Found ${data.rowCount} bridge records.`);
//         addBotTable(data);
//         setLastQuerySignature(currentSignature); // save signature
//         setLastTableData(data.data); // optional for PDF
//         setShowContinuePopup(true);
//       } else {
//         addBotText("No records found.");
//         setLastQuerySignature(null);
//         setLastTableData(null);
//       }
//     } catch {
//       setIsTyping(false);
//       setIsSending(false);
//       addBotText("❌ Backend error.");
//     }

//     setInput("");
//   }, [
//     selectionPath,
//     tempLocationSelection,
//     activeLocationColumn,
//     isSending,
//     lastQuerySignature,
//   ]);

//   /* ---------- CONTINUE ---------- */
//   const handleContinueYes = () => {
//     setShowContinuePopup(false);

//     setSelectionPath({});
//     setFinalSelections({});
//     setTempLocationSelection([]);
//     setActiveColumn(null);
//     setActiveLocationColumn(null);
//     setLastTableData(null);
//     setLastQuerySignature(null); // reset signature

//     addBotText("Please choose an option :");
//     addBotOptions(["Bridge", "Track"]);
//   };

//   const handleContinueNo = () => {
//     setChatStage("closed");
//     setShowContinuePopup(false);

//     setSelectionPath({});
//     setFinalSelections({});
//     setTempLocationSelection([]);
//     setActiveColumn(null);
//     setActiveLocationColumn(null);
//     setLastTableData(null);
//     setLastQuerySignature(null); // reset signature

//     setIsTyping(false);
//     setIsSending(false);
//   };

//   /* ---------- PDF ---------- */
//   const downloadTablePDF = (tableData) => {
//     if (!tableData?.data) return;

//     const doc = new jsPDF({
//       orientation: "landscape",
//       unit: "pt",
//       format: "a3",
//     });

//     const columns = tableData.columns.map((col) => ({
//       header: col.replace(/_/g, " ").toUpperCase(), // optional: uppercase headers
//       dataKey: col,
//     }));

//     autoTable(doc, {
//       columns,
//       body: tableData.data,
//       startY: 40,
//       headStyles: {
//         fillColor: [30, 136, 229], // nice blue header
//         textColor: 255,
//         fontStyle: "bold",
//         halign: "center",
//         fontSize: 10, // bigger header font
//       },
//       bodyStyles: {
//         fontSize: 9, // bigger table font
//         textColor: [33, 33, 33], // dark gray for clarity
//         lineColor: [200, 200, 200],
//         lineWidth: 0.5,
//         cellPadding: 6, // slightly bigger padding
//       },
//       alternateRowStyles: {
//         fillColor: [245, 245, 245], // light gray for alternating rows
//       },
//       tableLineColor: [50, 50, 50],
//       tableLineWidth: 0.5,
//       styles: {
//         overflow: "linebreak",
//         cellWidth: "wrap",
//       },
//     });

//     doc.save("Bridge_Data.pdf");
//   };

//   /* ---------- UI ---------- */
//   return (
//     <>
//       {chatStage === "closed" && (
//         <button
//           className="chat-launcher"
//           onClick={() => {
//             setChatStage("intro");
//             setMessages([]);
//             setSelectionPath({});
//             setFinalSelections({});
//             setTempLocationSelection([]);
//           }}
//         >
//           💬 Chat with IR
//         </button>
//       )}

//       {chatStage === "intro" && (
//         <ChatIntro
//           onStart={() => {
//             setChatStage("chat");
//             addBotText("👋 Welcome to Indian Railways");
//             addBotOptions(["Bridge", "Track"]);
//           }}
//           onClose={() => setChatStage("closed")}
//         />
//       )}

//       {chatStage === "chat" && (
//         <div className="chatbot-wrapper">
//           <div className="chatbot-box">
//             <div className="chat-header">
//               <div className="header-left">
//                 <img src="/images.jfif" alt="logo" className="profile-img" />
//                 <div className="header-text">
//                   <span className="header-name">Indian Railways</span>
//                   <span className="header-subtitle">
//                     Railway Data Assistant System
//                   </span>
//                 </div>
//               </div>
//               <button
//                 className="close-btn"
//                 onClick={() => setChatStage("closed")}
//               >
//                 ✕
//               </button>
//             </div>

//             <div className="chat-body" ref={chatBodyRef}>
//               {messages.map((msg, i) => {
//                 if (msg.type === "text")
//                   return (
//                     <div
//                       key={i}
//                       className={
//                         msg.sender === "user" ? "user-msg" : "bot-msg"
//                       }
//                     >
//                       {msg.text}
//                     </div>
//                   );

//                 if (msg.type === "options")
//                   return (
//                     <div key={i} className="options-bubble">
//                       {msg.options.map((opt, idx) => (
//                         <button
//                           key={idx}
//                           className="question-btn"
//                           onClick={() => handleOptionClick(opt)}
//                         >
//                           {opt}
//                         </button>
//                       ))}
//                     </div>
//                   );

//                 if (msg.type === "table") {
//                   const { tableData } = msg;
//                   return (
//                     <div key={i} className="bot-msg table-wrapper">
//                       <button
//                         className="download-btn"
//                         onClick={() => downloadTablePDF(tableData)}
//                       >
//                         ⬇ Download
//                       </button>

//                       <div className="table-scroll-container">
//                         <table className="data-table">
//                           <thead>
//                             <tr>
//                               {tableData.columns.map((col) => (
//                                 <th key={col}>
//                                   {col.replace(/_/g, " ")}
//                                 </th>
//                               ))}
//                             </tr>
//                           </thead>
//                           <tbody>
//                             {tableData.data.map((row, ri) => (
//                               <tr key={ri}>
//                                 {tableData.columns.map((col) => (
//                                   <td key={col}>{row[col]}</td>
//                                 ))}
//                               </tr>
//                             ))}
//                           </tbody>
//                         </table>
//                       </div>
//                     </div>
//                   );
//                 }

//                 return null;
//               })}

//               {isTyping && <div className="bot-msg">Typing…</div>}

//               {showContinuePopup && (
//                 <div className="bot-msg continue-inline-msg">
//                   <span>Do you want to continue?</span>
//                   <button onClick={handleContinueYes}>Yes</button>
//                   <button onClick={handleContinueNo}>No</button>
//                 </div>
//               )}
//             </div>

//             <div className="chat-footer">
//               <input
//                 value={input}
//                 onChange={(e) => setInput(e.target.value)}
//                 onKeyDown={(e) => e.key === "Enter" && handleSend()}
//                 placeholder="Select options, then click ➤"
//               />
//               <button onClick={handleSend}>➤</button>
//             </div>
//           </div>
//         </div>
//       )}
//     </>
//   );
// };

// export default App; 


























































































































