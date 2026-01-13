import axios from "axios";

const API_BASE = "http://localhost:5000/api";

export const getNextOptions = (selectedOption) => {
    return axios.post(`${API_BASE}/get-options`, {
        selected_option: selectedOption
    });
};

export const getFinalResponse = (selectionPath) => {
    return axios.post(`${API_BASE}/get-response`, selectionPath);
};
