import { Routes, Route } from 'react-router-dom';
import MainLayout from './layouts/MainLayout';
import Home from './pages/Home';
import Login from './pages/Login';
import Signup from './pages/Signup';
import Dashboard from './pages/Dashboard';
import Hospitals from './pages/Hospitals';
import HospitalDetail from './pages/HospitalDetail';
import CompareHospitals from './pages/CompareHospitals';
import SymptomChecker from './pages/SymptomChecker';
import DoctorSummary from './pages/DoctorSummary';
import Emergency from './pages/Emergency';
import AIAssistant from './pages/AIAssistant';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';

// Location is requested by the pages that need it (Hospitals, Emergency,
// Symptom Checker), when they need it — not on every page load.
function App() {
  return (
    <Routes>
      <Route path="/" element={<MainLayout />}>
        <Route index element={<Home />} />
        <Route path="login" element={<Login />} />
        <Route path="signup" element={<Signup />} />
        <Route path="forgot-password" element={<ForgotPassword />} />
        <Route path="reset-password" element={<ResetPassword />} />
        <Route path="dashboard" element={<Dashboard />} />
        <Route path="emergency" element={<Emergency />} />
        <Route path="hospitals" element={<Hospitals />} />
        <Route path="hospitals/:id" element={<HospitalDetail />} />
        <Route path="compare-hospitals" element={<CompareHospitals />} />
        <Route path="compare" element={<CompareHospitals />} />
        <Route path="symptom-checker" element={<SymptomChecker />} />
        <Route path="doctor-summary" element={<DoctorSummary />} />
        <Route path="ai-assistant" element={<AIAssistant />} />
        <Route path="chat" element={<AIAssistant />} />
      </Route>
    </Routes>
  );
}

export default App;
